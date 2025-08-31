from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
import uvicorn
import os
import tempfile
import shutil
from pathlib import Path
import asyncio
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()
import json
from typing import Optional
import uuid
from datetime import datetime

from models import ModelRequest, ModelResponse, GenerationStatus, PartRequest, AssemblyRequest, Part, Assembly
from improved_cadquery_service import ImprovedCADQueryService
from ai_service import AIService
from parts_library import parts_library

app = FastAPI(
    title="CADQuery 3D Model Generator",
    description="AI-powered 3D model generation using CADQuery",
    version="1.0.0"
)

# CORS middleware for frontend integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Configure this properly for production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Create necessary directories
UPLOAD_DIR = Path("uploads")
UPLOAD_DIR.mkdir(exist_ok=True)

# Mount static files for serving generated models
app.mount("/files", StaticFiles(directory="uploads"), name="files")

# Initialize services
ai_service = AIService()
cadquery_service = ImprovedCADQueryService()

# In-memory storage for generation status (use Redis in production)
generation_status = {}

# Store successful code patterns for learning (simple in-memory cache)
successful_patterns = []

@app.get("/")
async def root():
    return {"message": "CADQuery 3D Model Generator API", "status": "running"}

@app.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.now().isoformat()}

@app.post("/api/create-model", response_model=ModelResponse)
async def create_model(request: ModelRequest):
    """Create a 3D model from description with intelligent error correction"""
    generation_id = str(uuid.uuid4())
    max_retries = 3
    current_retry = 0
    
    try:
        # Initialize status
        generation_status[generation_id] = {
            "status": "generating_code",
            "message": "AI is creating custom 3D model code",
            "progress": 5,
            "created_at": datetime.now().isoformat(),
            "retry_count": 0
        }
        
        cadquery_code = None
        error_context = None
        
        while current_retry < max_retries:
            try:
                # Phase 1: Generate or fix CADQuery code using AI
                if error_context:
                    generation_status[generation_id].update({
                        "status": "generating_code",
                        "message": f"Fixing code issues (attempt {current_retry + 1}/{max_retries})...",
                        "progress": 10 + (current_retry * 5),
                        "retry_count": current_retry
                    })
                    cadquery_code = await ai_service.generate_cadquery_code(
                        request.description, 
                        getattr(request, 'assembly_mode', False),
                        error_context
                    )
                else:
                    # Update progress during code generation
                    generation_status[generation_id].update({
                        "status": "generating_code",
                        "message": "AI is creating custom 3D model code",
                        "progress": 25
                    })
                    
                    cadquery_code = await ai_service.generate_cadquery_code(
                        request.description, 
                        getattr(request, 'assembly_mode', False)
                    )
                
                if not cadquery_code:
                    raise Exception("Failed to generate CADQuery code")
                
                # Phase 2: Execute CADQuery code in Docker container
                generation_status[generation_id].update({
                    "status": "executing_code",
                    "message": "Executing CADQuery code in secure environment",
                    "progress": 50
                })
                
                # Phase 3: Render 3D model
                generation_status[generation_id].update({
                    "status": "rendering_model",
                    "message": "Preparing interactive 3D visualization",
                    "progress": 75
                })
                
                # Execute CADQuery code and generate files
                result = await cadquery_service.execute_cadquery_code(
                    cadquery_code, 
                    generation_id,
                    request.file_format or "step"
                )
                
                if result["success"]:
                    # Success! Update final status
                    generation_status[generation_id].update({
                        "status": "completed",
                        "message": "Model generated successfully",
                        "progress": 100,
                        "file_url": f"/files/{result['filename']}",
                        "filename": result["filename"],
                        "retry_count": current_retry
                    })
                    
                    return ModelResponse(
                        generation_id=generation_id,
                        status="completed",
                        message="Model generated successfully",
                        file_url=f"/files/{result['filename']}",
                        filename=result["filename"],
                        cadquery_code=cadquery_code
                    )
                else:
                    # Execution failed, analyze error for targeted fixing
                    error_context = ai_service.analyze_execution_error(
                        cadquery_code, 
                        result["error"]
                    )
                    current_retry += 1
                    
                    if current_retry >= max_retries:
                        raise Exception(f"Failed to generate working code after {max_retries} attempts. Last error: {result['error']}")
                    
                    # Continue to next retry with error context
                    continue
                    
            except Exception as inner_e:
                current_retry += 1
                if current_retry >= max_retries:
                    raise inner_e
                
                # For non-execution errors, create basic error context
                if cadquery_code:
                    error_context = ai_service.analyze_execution_error(
                        cadquery_code, 
                        str(inner_e)
                    )
                
                continue
        
        # If we get here, all retries failed
        raise Exception(f"Failed to generate model after {max_retries} attempts")
        
    except Exception as e:
        if generation_id in generation_status:
            generation_status[generation_id].update({
                "status": "error",
                "message": str(e),
                "progress": 0,
                "retry_count": current_retry
            })
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/status/{generation_id}")
async def get_generation_status(generation_id: str):
    """Get the status of a model generation"""
    if generation_id not in generation_status:
        raise HTTPException(status_code=404, detail="Generation not found")
    
    return generation_status[generation_id]

@app.get("/api/stream/{generation_id}")
async def stream_generation_status(generation_id: str):
    """Stream real-time updates for model generation"""
    async def event_generator():
        while generation_id in generation_status:
            status = generation_status[generation_id]
            yield f"data: {json.dumps(status)}\n\n"
            
            if status["status"] in ["completed", "error"]:
                break
                
            await asyncio.sleep(1)
    
    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
        }
    )

@app.get("/api/download/{filename}")
async def download_file(filename: str):
    """Download generated model file"""
    file_path = UPLOAD_DIR / filename
    
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    
    return FileResponse(
        path=str(file_path),
        filename=filename,
        media_type="application/octet-stream"
    )

@app.get("/api/examples")
async def get_examples():
    """Get example CADQuery descriptions"""
    return {
        "examples": [
            {
                "title": "Simple Bracket",
                "description": "Create a bracket with a 50x20x5mm base and a 5mm hole in the center",
                "category": "mechanical"
            },
            {
                "title": "Gear",
                "description": "Create a gear with 20 teeth, 50mm diameter, and 10mm thickness",
                "category": "mechanical"
            },
            {
                "title": "Box with Rounded Corners",
                "description": "Create a 100x50x30mm box with 5mm rounded corners",
                "category": "basic"
            },
            {
                "title": "Cylinder with Hole",
                "description": "Create a cylinder with 30mm diameter, 20mm height, and a 10mm hole through the center",
                "category": "basic"
            },
            {
                "title": "Custom Bracket",
                "description": "Create an L-shaped bracket with 40mm arms, 5mm thickness, and mounting holes",
                "category": "mechanical"
            }
        ]
    }

# NEW PARTS LIBRARY ENDPOINTS
@app.post("/api/create-part", response_model=Part)
async def create_part(request: PartRequest):
    """Create a new individual part"""
    try:
        part = await parts_library.create_part(request)
        return part
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/parts", response_model=list[Part])
async def get_all_parts():
    """Get all parts in the library"""
    try:
        parts = parts_library.get_all_parts()
        return parts
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/parts/{part_id}", response_model=Part)
async def get_part(part_id: str):
    """Get a specific part by ID"""
    try:
        part = parts_library.get_part(part_id)
        if not part:
            raise HTTPException(status_code=404, detail="Part not found")
        return part
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/parts/category/{category}", response_model=list[Part])
async def get_parts_by_category(category: str):
    """Get parts by category"""
    try:
        parts = parts_library.get_parts_by_category(category)
        return parts
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/create-assembly", response_model=Assembly)
async def create_assembly(request: AssemblyRequest):
    """Create an assembly from existing parts"""
    try:
        assembly = await parts_library.create_assembly(request)
        return assembly
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/assemblies", response_model=list[Assembly])
async def get_all_assemblies():
    """Get all assemblies in the library"""
    try:
        assemblies = parts_library.get_all_assemblies()
        return assemblies
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/assemblies/{assembly_id}", response_model=Assembly)
async def get_assembly(assembly_id: str):
    """Get a specific assembly by ID"""
    try:
        assembly = parts_library.get_assembly(assembly_id)
        if not assembly:
            raise HTTPException(status_code=404, detail="Assembly not found")
        return assembly
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/assemblies/{assembly_id}/storage")
async def get_assembly_storage_info(assembly_id: str):
    """Get local storage information for an assembly"""
    try:
        assemblies_dir = Path("uploads/assemblies")
        assembly_dir = assemblies_dir / assembly_id
        
        if not assembly_dir.exists():
            raise HTTPException(status_code=404, detail="Assembly storage not found")
        
        # Read metadata
        metadata_file = assembly_dir / "metadata.json"
        metadata = {}
        if metadata_file.exists():
            with open(metadata_file, 'r') as f:
                metadata = json.load(f)
        
        # List all files in assembly directory
        files = []
        for file_path in assembly_dir.iterdir():
            if file_path.is_file():
                files.append({
                    "name": file_path.name,
                    "size": file_path.stat().st_size,
                    "modified": datetime.fromtimestamp(file_path.stat().st_mtime).isoformat(),
                    "download_url": f"/api/assemblies/{assembly_id}/download/{file_path.name}"
                })
        
        return {
            "assembly_id": assembly_id,
            "storage_path": str(assembly_dir),
            "metadata": metadata,
            "files": files
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/assemblies/{assembly_id}/download/{filename}")
async def download_assembly_file(assembly_id: str, filename: str):
    """Download a specific file from assembly storage"""
    try:
        assemblies_dir = Path("uploads/assemblies")
        assembly_dir = assemblies_dir / assembly_id
        file_path = assembly_dir / filename
        
        if not file_path.exists() or not file_path.is_file():
            raise HTTPException(status_code=404, detail="File not found")
        
        return FileResponse(
            path=str(file_path),
            filename=filename,
            media_type="application/octet-stream"
        )
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/local-storage/assemblies")
async def list_local_assemblies():
    """List all assemblies in local storage"""
    try:
        assemblies_dir = Path("uploads/assemblies")
        
        if not assemblies_dir.exists():
            return {"assemblies": []}
        
        assemblies = []
        for assembly_dir in assemblies_dir.iterdir():
            if assembly_dir.is_dir():
                metadata_file = assembly_dir / "metadata.json"
                if metadata_file.exists():
                    with open(metadata_file, 'r') as f:
                        metadata = json.load(f)
                    
                    # Count files
                    file_count = len([f for f in assembly_dir.iterdir() if f.is_file()])
                    
                    assemblies.append({
                        "id": assembly_dir.name,
                        "name": metadata.get("name", "Unknown"),
                        "description": metadata.get("description", ""),
                        "created_at": metadata.get("created_at", ""),
                        "parts_count": metadata.get("parts_count", 0),
                        "file_count": file_count,
                        "storage_path": str(assembly_dir)
                    })
        
        return {"assemblies": assemblies}
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
