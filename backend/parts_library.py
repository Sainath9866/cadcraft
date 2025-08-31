"""
Parts Library Service - Manages individual parts and assemblies
"""
import json
import os
import uuid
from datetime import datetime
from typing import Dict, List, Optional, Any
from pathlib import Path

from models import Part, Assembly, PartRequest, AssemblyRequest, AssemblyPart
from improved_cadquery_service import ImprovedCADQueryService
from ai_service import AIService
import shutil

class PartsLibrary:
    def __init__(self):
        self.parts_file = "parts_library.json"
        self.assemblies_file = "assemblies_library.json"
        self.ai_service = AIService()
        self.cadquery_service = ImprovedCADQueryService()
        self._ensure_files_exist()
    
    def _ensure_files_exist(self):
        """Create library files if they don't exist"""
        if not os.path.exists(self.parts_file):
            with open(self.parts_file, 'w') as f:
                json.dump({}, f)
        
        if not os.path.exists(self.assemblies_file):
            with open(self.assemblies_file, 'w') as f:
                json.dump({}, f)
    
    def _load_parts(self) -> Dict[str, Part]:
        """Load all parts from file"""
        try:
            with open(self.parts_file, 'r') as f:
                data = json.load(f)
                return {part_id: Part(**part_data) for part_id, part_data in data.items()}
        except (FileNotFoundError, json.JSONDecodeError):
            return {}
    
    def _save_parts(self, parts: Dict[str, Part]):
        """Save all parts to file"""
        with open(self.parts_file, 'w') as f:
            data = {part_id: part.dict() for part_id, part in parts.items()}
            json.dump(data, f, indent=2, default=str)
    
    def _load_assemblies(self) -> Dict[str, Assembly]:
        """Load all assemblies from file"""
        try:
            with open(self.assemblies_file, 'r') as f:
                data = json.load(f)
                return {assembly_id: Assembly(**assembly_data) for assembly_id, assembly_data in data.items()}
        except (FileNotFoundError, json.JSONDecodeError):
            return {}
    
    def _save_assemblies(self, assemblies: Dict[str, Assembly]):
        """Save all assemblies to file"""
        with open(self.assemblies_file, 'w') as f:
            data = {assembly_id: assembly.dict() for assembly_id, assembly in assemblies.items()}
            json.dump(data, f, indent=2, default=str)
    
    async def create_part(self, request: PartRequest) -> Part:
        """Create a new individual part"""
        part_id = f"part_{uuid.uuid4()}"
        
        # Generate CADQuery code for the part
        cadquery_code = await self.ai_service.generate_cadquery_code(
            f"Create a {request.name}: {request.description}. "
            f"This should be a single part, not an assembly. "
            f"Export as STL file with filename '{part_id}.stl'"
        )
        
        # Execute the code
        result = await self.cadquery_service.execute_cadquery_code(cadquery_code, part_id)
        
        if not result.get("success", False):
            raise Exception(f"Failed to create part: {result.get('error', 'Unknown error')}")
        
        # Create part object
        file_url = result.get("file_url", "")
        # Ensure file_url is a full URL path (starts with /)
        if file_url and not file_url.startswith('/'):
            file_url = f"/{file_url}"
        
        part = Part(
            id=part_id,
            name=request.name,
            description=request.description,
            category=request.category,
            file_url=file_url,
            filename=result.get("filename", ""),
            cadquery_code=cadquery_code,
            metadata={
                "dimensions": self._extract_dimensions(cadquery_code),
                "created_by": "ai"
            },
            created_at=datetime.now()
        )
        
        # Save to library
        parts = self._load_parts()
        parts[part_id] = part
        self._save_parts(parts)
        
        return part
    
    def get_part(self, part_id: str) -> Optional[Part]:
        """Get a specific part by ID"""
        parts = self._load_parts()
        return parts.get(part_id)
    
    def get_all_parts(self) -> List[Part]:
        """Get all parts in the library"""
        parts = self._load_parts()
        return list(parts.values())
    
    def get_parts_by_category(self, category: str) -> List[Part]:
        """Get parts by category"""
        parts = self._load_parts()
        return [part for part in parts.values() if part.category == category]
    
    async def create_assembly(self, request: AssemblyRequest) -> Assembly:
        """Create an assembly from existing parts with intelligent error correction"""
        assembly_id = f"assembly_{uuid.uuid4()}"
        max_retries = 3
        current_retry = 0
        
        # Load parts library
        parts = self._load_parts()
        
        # Validate all parts exist
        for assembly_part in request.parts:
            if assembly_part.part_id not in parts:
                raise Exception(f"Part {assembly_part.part_id} not found in library")
        
        error_context = None
        
        while current_retry < max_retries:
            try:
                # Generate assembly CADQuery code with AI assistance
                if error_context:
                    assembly_code = await self._generate_assembly_code_with_ai_fix(
                        request, parts, error_context
                    )
                else:
                    assembly_code = await self._generate_assembly_code_with_ai(
                        request, parts
                    )
                
                # Execute the assembly code
                result = await self.cadquery_service.execute_cadquery_code(
                    assembly_code, assembly_id, "step"
                )
                
                if result.get("success", False):
                    # Success! Create assembly object
                    file_url = result.get("file_url", "")
                    if file_url and not file_url.startswith('/'):
                        file_url = f"/{file_url}"
                    
                    assembly = Assembly(
                        id=assembly_id,
                        name=request.name,
                        description=request.description,
                        parts=request.parts,
                        file_url=file_url,
                        filename=result.get("filename", ""),
                        cadquery_code=assembly_code,
                        created_at=datetime.now()
                    )
                    
                    # Save to library and local storage
                    assemblies = self._load_assemblies()
                    assemblies[assembly_id] = assembly
                    self._save_assemblies(assemblies)
                    
                    # Save to local storage
                    await self._save_assembly_to_local_storage(assembly, result)
                    
                    return assembly
                else:
                    # Execution failed, analyze error for targeted fixing
                    error_context = self.ai_service.analyze_execution_error(
                        assembly_code, 
                        result.get("error", "Unknown error")
                    )
                    current_retry += 1
                    
                    if current_retry >= max_retries:
                        raise Exception(f"Failed to create assembly after {max_retries} attempts. Last error: {result.get('error')}")
                    
                    continue
                    
            except Exception as e:
                current_retry += 1
                if current_retry >= max_retries:
                    raise e
                
                # Create error context for next attempt
                if 'assembly_code' in locals():
                    error_context = self.ai_service.analyze_execution_error(
                        assembly_code, str(e)
                    )
                
                continue
        
        raise Exception(f"Failed to create assembly after {max_retries} attempts")
    
    def get_assembly(self, assembly_id: str) -> Optional[Assembly]:
        """Get a specific assembly by ID"""
        assemblies = self._load_assemblies()
        return assemblies.get(assembly_id)
    
    def get_all_assemblies(self) -> List[Assembly]:
        """Get all assemblies in the library"""
        assemblies = self._load_assemblies()
        return list(assemblies.values())
    
    def _extract_dimensions(self, cadquery_code: str) -> Dict[str, Any]:
        """Extract dimensions from CADQuery code"""
        # Simple dimension extraction - can be improved
        dimensions = {}
        
        # Look for common dimension patterns
        import re
        
        # Find box dimensions
        box_match = re.search(r'\.box\(([^)]+)\)', cadquery_code)
        if box_match:
            dims = box_match.group(1).split(',')
            if len(dims) >= 3:
                try:
                    dimensions = {
                        "width": float(dims[0].strip()),
                        "height": float(dims[1].strip()),
                        "depth": float(dims[2].strip())
                    }
                except ValueError:
                    # Store as strings if can't convert to float
                    dimensions = {
                        "width": dims[0].strip(),
                        "height": dims[1].strip(),
                        "depth": dims[2].strip()
                    }
        
        # Find circle radius
        circle_match = re.search(r'\.circle\(([^)]+)\)', cadquery_code)
        if circle_match:
            try:
                radius = float(circle_match.group(1).strip())
                dimensions["radius"] = radius
                dimensions["diameter"] = radius * 2
            except ValueError:
                # Store as string if can't convert to float
                radius_str = circle_match.group(1).strip()
                dimensions["radius"] = radius_str
                dimensions["diameter"] = f"2 * {radius_str}"
        
        return dimensions
    
    async def _generate_assembly_code_with_ai(self, request: AssemblyRequest, parts: Dict[str, Part]) -> str:
        """Generate high-quality assembly CADQuery code using AI with simplified approach"""
        
        # Extract clean part creation code for each part
        clean_parts_code = []
        for i, assembly_part in enumerate(request.parts):
            part = parts[assembly_part.part_id]
            clean_code = self._extract_clean_part_code(part.cadquery_code, f"part_{i+1}")
            clean_parts_code.append({
                "name": part.name,
                "variable": f"part_{i+1}",
                "code": clean_code,
                "position": assembly_part.position,
                "rotation": assembly_part.rotation,
                "scale": assembly_part.scale
            })
        
        # Create simplified assembly prompt
        assembly_prompt = f"""Create a WORKING CADQuery assembly for: {request.name}
Description: {request.description}

CRITICAL ASSEMBLY RULES:
1. Use the EXACT part code provided below - DO NOT modify the geometry
2. Create simple positioning using .translate() for each part
3. DO NOT use cq.Assembly() - it's complex and error-prone
4. Instead, union all parts together into a single solid
5. Keep positioning simple and logical
6. Center the final assembly at origin

PARTS TO COMBINE:
"""
        
        for part_info in clean_parts_code:
            assembly_prompt += f"""

# {part_info['name']} - Position: {part_info['position']}
{part_info['code']}
"""
        
        assembly_prompt += f"""

ASSEMBLY TEMPLATE:
```python
import cadquery as cq
import math

# Create all parts
{chr(10).join([part['code'] for part in clean_parts_code])}

# Position parts according to assembly requirements
"""
        
        for i, part_info in enumerate(clean_parts_code):
            pos = part_info['position']
            assembly_prompt += f"""
{part_info['variable']}_positioned = {part_info['variable']}.translate(({pos[0]}, {pos[1]}, {pos[2]}))"""
        
        assembly_prompt += f"""

# Combine all parts into assembly
result = {clean_parts_code[0]['variable']}_positioned
"""
        
        for i in range(1, len(clean_parts_code)):
            part_var = clean_parts_code[i]['variable']
            assembly_prompt += f"""
try:
    result = result.union({part_var}_positioned)
except:
    # If union fails, keep parts separate
    pass"""
        
        assembly_prompt += f"""

# Center the assembly
bbox = result.val().BoundingBox()
center_x = -(bbox.xmin + bbox.xmax) / 2
center_y = -(bbox.ymin + bbox.ymax) / 2
center_z = -bbox.zmin
result = result.translate((center_x, center_y, center_z))

# Export
cq.exporters.export(result, "{request.name.replace(' ', '_')}_assembly.step")
cq.exporters.export(result, "{request.name.replace(' ', '_')}_assembly.stl", exportType="STL")
```

Generate the EXACT code following this template:
"""
        
        # Use AI service to generate assembly code
        assembly_code = await self.ai_service.generate_cadquery_code(
            assembly_prompt, 
            assembly_mode=False  # Use regular mode for simpler generation
        )
        
        return assembly_code
    
    def _extract_clean_part_code(self, original_code: str, variable_name: str) -> str:
        """Extract clean part creation code without imports/exports"""
        lines = original_code.split('\n')
        clean_lines = []
        
        for line in lines:
            # Skip imports, exports, and empty lines
            if (line.strip().startswith('import') or 
                line.strip().startswith('cq.exporters') or 
                line.strip().startswith('#') or 
                line.strip() == ''):
                continue
            
            # Replace 'result =' with the new variable name
            if 'result =' in line:
                line = line.replace('result =', f'{variable_name} =')
            elif line.strip().startswith('result'):
                line = line.replace('result', variable_name)
            
            clean_lines.append(line)
        
        # If no variable assignment found, wrap the code
        if not any(f'{variable_name} =' in line for line in clean_lines):
            if clean_lines:
                # Find the main workplane creation
                main_code = '\n'.join(clean_lines)
                if 'cq.Workplane' in main_code:
                    return f'{variable_name} = {main_code.strip()}'
        
        return '\n'.join(clean_lines)
    
    async def _generate_assembly_code_with_ai_fix(self, request: AssemblyRequest, parts: Dict[str, Part], error_context: Dict) -> str:
        """Generate fixed assembly code using error context with fallback to simple approach"""
        try:
            # Try AI fix first
            fixed_code = await self.ai_service.generate_cadquery_code(
                f"Fix assembly: {request.name} - {request.description}",
                assembly_mode=False,
                error_context=error_context
            )
            return fixed_code
        except:
            # Fallback to simple assembly generation
            return self._generate_assembly_code(request, parts)
    
    async def _save_assembly_to_local_storage(self, assembly: Assembly, execution_result: Dict):
        """Save assembly files to local storage with proper organization"""
        try:
            # Create assemblies directory if it doesn't exist
            assemblies_dir = Path("uploads/assemblies")
            assemblies_dir.mkdir(parents=True, exist_ok=True)
            
            # Create assembly-specific directory
            assembly_dir = assemblies_dir / assembly.id
            assembly_dir.mkdir(exist_ok=True)
            
            # Save assembly metadata
            metadata = {
                "id": assembly.id,
                "name": assembly.name,
                "description": assembly.description,
                "created_at": assembly.created_at.isoformat(),
                "parts_count": len(assembly.parts),
                "file_url": assembly.file_url,
                "filename": assembly.filename
            }
            
            metadata_file = assembly_dir / "metadata.json"
            with open(metadata_file, 'w') as f:
                json.dump(metadata, f, indent=2)
            
            # Save CADQuery code
            code_file = assembly_dir / "assembly_code.py"
            with open(code_file, 'w') as f:
                f.write(assembly.cadquery_code)
            
            # Copy generated files to assembly directory
            if assembly.filename:
                source_file = Path("uploads") / assembly.filename
                if source_file.exists():
                    dest_file = assembly_dir / assembly.filename
                    import shutil
                    shutil.copy2(source_file, dest_file)
            
            print(f"✅ Assembly {assembly.id} saved to local storage at {assembly_dir}")
            
        except Exception as e:
            print(f"⚠️ Failed to save assembly to local storage: {e}")
    
    def _generate_assembly_code(self, request: AssemblyRequest, parts: Dict[str, Part]) -> str:
        """Simplified assembly code generation (fallback)"""
        code_lines = [
            "import cadquery as cq",
            "import math",
            "",
            f"# Assembly: {request.name}",
            f"# Description: {request.description}",
            "",
        ]
        
        # Create each part with clean code
        positioned_parts = []
        for i, assembly_part in enumerate(request.parts):
            part = parts[assembly_part.part_id]
            part_var = f"part_{i+1}"
            
            # Get clean part code
            clean_code = self._extract_clean_part_code(part.cadquery_code, part_var)
            
            code_lines.extend([
                f"# Create {part.name}",
                clean_code,
                ""
            ])
            
            # Position the part
            pos = assembly_part.position
            positioned_var = f"{part_var}_positioned"
            positioned_parts.append(positioned_var)
            
            code_lines.extend([
                f"# Position {part.name}",
                f"{positioned_var} = {part_var}.translate(({pos[0]}, {pos[1]}, {pos[2]}))",
                ""
            ])
        
        # Combine all parts
        if positioned_parts:
            code_lines.extend([
                "# Combine all parts",
                f"result = {positioned_parts[0]}"
            ])
            
            for part_var in positioned_parts[1:]:
                code_lines.extend([
                    "try:",
                    f"    result = result.union({part_var})",
                    "except:",
                    "    pass  # Keep parts separate if union fails"
                ])
        
        # Center and export
        code_lines.extend([
            "",
            "# Center the assembly",
            "bbox = result.val().BoundingBox()",
            "center_x = -(bbox.xmin + bbox.xmax) / 2",
            "center_y = -(bbox.ymin + bbox.ymax) / 2",
            "center_z = -bbox.zmin",
            "result = result.translate((center_x, center_y, center_z))",
            "",
            "# Export assembly",
            f"cq.exporters.export(result, '{request.name.replace(' ', '_')}_assembly.step')",
            f"cq.exporters.export(result, '{request.name.replace(' ', '_')}_assembly.stl', exportType='STL')",
        ])
        
        return "\n".join(code_lines)

# Global instance
parts_library = PartsLibrary()
