from pydantic import BaseModel, Field
from typing import Optional, Literal, List, Dict, Any
from enum import Enum
from datetime import datetime

class FileFormat(str, Enum):
    STEP = "step"
    STL = "stl"

class ModelRequest(BaseModel):
    description: str = Field(..., description="Description of the 3D model to generate", min_length=10, max_length=1000)
    file_format: Optional[FileFormat] = Field(FileFormat.STEP, description="Output file format")
    assembly_mode: Optional[bool] = Field(False, description="Whether to generate an assembly with multiple parts")
    
    class Config:
        schema_extra = {
            "example": {
                "description": "Create a bracket with a 50x20x5mm base and a 5mm hole in the center",
                "file_format": "step"
            }
        }

class GenerationStatus(str, Enum):
    GENERATING_CODE = "generating_code"
    RENDERING_MODEL = "rendering_model"
    COMPLETED = "completed"
    ERROR = "error"

class ModelResponse(BaseModel):
    generation_id: str
    status: GenerationStatus
    message: str
    file_url: Optional[str] = None
    filename: Optional[str] = None
    cadquery_code: Optional[str] = None
    
    class Config:
        schema_extra = {
            "example": {
                "generation_id": "123e4567-e89b-12d3-a456-426614174000",
                "status": "completed",
                "message": "Model generated successfully",
                "file_url": "/files/bracket_123.step",
                "filename": "bracket_123.step",
                "cadquery_code": "import cadquery as cq\n..."
            }
        }

class StatusResponse(BaseModel):
    generation_id: str
    status: GenerationStatus
    message: str
    progress: int = Field(..., ge=0, le=100)
    created_at: str
    file_url: Optional[str] = None
    filename: Optional[str] = None

# NEW PARTS LIBRARY MODELS
class PartRequest(BaseModel):
    name: str = Field(..., description="Name of the part", min_length=3, max_length=100)
    description: str = Field(..., description="Description of the part to generate", min_length=10, max_length=1000)
    category: Optional[str] = Field("general", description="Category of the part (e.g., 'hardware', 'mechanical', 'structural')")
    
    class Config:
        schema_extra = {
            "example": {
                "name": "Door Hinge",
                "description": "Create a door hinge with 2 leaves, 3mm thickness, and 6mm mounting holes",
                "category": "hardware"
            }
        }

class Part(BaseModel):
    id: str
    name: str
    description: str
    category: str
    file_url: str
    filename: str
    cadquery_code: str
    metadata: Dict[str, Any] = Field(default_factory=dict)
    created_at: datetime
    
    class Config:
        schema_extra = {
            "example": {
                "id": "part_123e4567-e89b-12d3-a456-426614174000",
                "name": "Door Hinge",
                "description": "Create a door hinge with 2 leaves, 3mm thickness, and 6mm mounting holes",
                "category": "hardware",
                "file_url": "/files/part_123.stl",
                "filename": "part_123.stl",
                "cadquery_code": "import cadquery as cq\n...",
                "metadata": {"dimensions": {"width": 50, "height": 30, "thickness": 3}},
                "created_at": "2024-01-01T12:00:00Z"
            }
        }

class AssemblyPart(BaseModel):
    part_id: str
    position: List[float] = Field(..., description="Position [x, y, z] in mm")
    rotation: List[float] = Field([0, 0, 0], description="Rotation [rx, ry, rz] in degrees")
    scale: float = Field(1.0, description="Scale factor")
    
    class Config:
        schema_extra = {
            "example": {
                "part_id": "part_123e4567-e89b-12d3-a456-426614174000",
                "position": [0, 0, 10],
                "rotation": [0, 0, 90],
                "scale": 1.0
            }
        }

class AssemblyRequest(BaseModel):
    name: str = Field(..., description="Name of the assembly", min_length=3, max_length=100)
    description: str = Field(..., description="Description of how parts should be assembled", min_length=10, max_length=1000)
    parts: List[AssemblyPart] = Field(..., description="List of parts and their positions in the assembly")
    
    class Config:
        schema_extra = {
            "example": {
                "name": "Door Assembly",
                "description": "Assemble door with hinge attached at the left edge",
                "parts": [
                    {
                        "part_id": "part_123e4567-e89b-12d3-a456-426614174000",
                        "position": [0, 0, 0],
                        "rotation": [0, 0, 0],
                        "scale": 1.0
                    }
                ]
            }
        }

class Assembly(BaseModel):
    id: str
    name: str
    description: str
    parts: List[AssemblyPart]
    file_url: str
    filename: str
    cadquery_code: str
    created_at: datetime
    
    class Config:
        schema_extra = {
            "example": {
                "id": "assembly_123e4567-e89b-12d3-a456-426614174000",
                "name": "Door Assembly",
                "description": "Assemble door with hinge attached at the left edge",
                "parts": [],
                "file_url": "/files/assembly_123.stl",
                "filename": "assembly_123.stl",
                "cadquery_code": "import cadquery as cq\n...",
                "created_at": "2024-01-01T12:00:00Z"
            }
        }
