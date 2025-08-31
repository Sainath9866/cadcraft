import os
import tempfile
import subprocess
import asyncio
import shutil
from pathlib import Path
from typing import Dict, Any, Optional
import uuid
import json
import re
import logging

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

class RealCADQueryService:
    def __init__(self):
        self.temp_dir = Path("temp_cadquery")
        self.temp_dir.mkdir(exist_ok=True)
        
    async def execute_cadquery_code(self, code: str, generation_id: str, file_format: str = "step") -> Dict[str, Any]:
        """
        Execute CADQuery code and generate real 3D model files
        """
        try:
            logger.info(f"Executing CADQuery code for generation_id: {generation_id}")
            
            # Create temporary directory for this generation
            temp_dir = self.temp_dir / generation_id
            temp_dir.mkdir(exist_ok=True)
            
            # Create Python script file
            script_path = temp_dir / "generate_model.py"
            
            # Clean and prepare the code
            cleaned_code = self._clean_cadquery_code(code)
            
            # Write the script
            with open(script_path, 'w', encoding='utf-8') as f:
                f.write(cleaned_code)
            
            logger.info(f"Created script: {script_path}")
            
            # Execute the script
            result = await self._execute_script(script_path, temp_dir, file_format)
            
            if result["success"]:
                # Move the generated file to uploads directory
                uploads_dir = Path("uploads")
                uploads_dir.mkdir(exist_ok=True)
                
                output_filename = f"model_{generation_id}.{file_format.upper()}"
                final_path = uploads_dir / output_filename
                
                if result["file_path"] and Path(result["file_path"]).exists():
                    shutil.move(result["file_path"], final_path)
                    logger.info(f"Generated file moved to: {final_path}")
                    
                    return {
                        "success": True,
                        "filename": output_filename,
                        "file_path": str(final_path)
                    }
                else:
                    logger.error("No output file was generated")
                    return {"success": False, "error": "No output file generated"}
            else:
                logger.error(f"Script execution failed: {result['error']}")
                return {"success": False, "error": result["error"]}
                
        except Exception as e:
            logger.error(f"Error in CADQuery execution: {e}")
            return {"success": False, "error": f"Execution error: {str(e)}"}
    
    def _clean_cadquery_code(self, code: str) -> str:
        """Clean and prepare CADQuery code for execution"""
        
        # Remove any markdown code blocks
        code = re.sub(r'```python\s*', '', code)
        code = re.sub(r'```\s*$', '', code)
        code = re.sub(r'```\s*\n', '\n', code)
        
        # Ensure proper imports
        if 'import cadquery as cq' not in code:
            code = 'import cadquery as cq\n' + code
        
        # Add file export at the end if not present
        if 'cq.exporters.export' not in code:
            code += '\n\n# Export the result\n'
            code += 'cq.exporters.export(result, "output.step")\n'
            code += 'cq.exporters.export(result, "output.stl")\n'
        
        return code
    
    async def _execute_script(self, script_path: Path, output_dir: Path, file_format: str) -> Dict[str, Any]:
        """Execute the Python script and capture output"""
        try:
            # Change to the output directory
            original_cwd = os.getcwd()
            os.chdir(output_dir)
            
            # Run the script
            process = await asyncio.create_subprocess_exec(
                'python', str(script_path),
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE
            )
            
            stdout, stderr = await process.communicate()
            
            # Restore original directory
            os.chdir(original_cwd)
            
            if process.returncode == 0:
                # Look for generated files
                output_files = list(output_dir.glob("*.step")) + list(output_dir.glob("*.stl"))
                
                if output_files:
                    return {
                        "success": True,
                        "file_path": str(output_files[0]),
                        "stdout": stdout.decode(),
                        "stderr": stderr.decode()
                    }
                else:
                    return {
                        "success": False,
                        "error": "No output files generated",
                        "stdout": stdout.decode(),
                        "stderr": stderr.decode()
                    }
            else:
                return {
                    "success": False,
                    "error": f"Script failed with return code {process.returncode}",
                    "stdout": stdout.decode(),
                    "stderr": stderr.decode()
                }
                
        except Exception as e:
            return {
                "success": False,
                "error": f"Execution error: {str(e)}"
            }
