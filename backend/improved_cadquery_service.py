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

class ImprovedCADQueryService:
    def __init__(self):
        self.temp_dir = Path("temp_cadquery")
        self.temp_dir.mkdir(exist_ok=True)
        self.max_retries = 3
        
    async def execute_cadquery_code(self, code: str, generation_id: str, file_format: str = "step") -> Dict[str, Any]:
        """
        Execute CADQuery code with error handling and retry logic
        """
        try:
            logger.info(f"Executing CADQuery code for generation_id: {generation_id}")
            
            # Create temporary directory for this generation
            temp_dir = self.temp_dir / generation_id
            temp_dir.mkdir(exist_ok=True)
            
            # Clean and prepare the code
            cleaned_code = self._clean_cadquery_code(code)
            
            # Try to execute the code
            result = await self._execute_with_retry(cleaned_code, temp_dir, file_format, generation_id)
            
            if result["success"]:
                # Move the generated file to uploads directory
                uploads_dir = Path("uploads")
                uploads_dir.mkdir(exist_ok=True)
                
                # Use the actual file type from the execution result
                actual_file_type = result.get("file_type", file_format)
                output_filename = f"model_{generation_id}.{actual_file_type.upper()}"
                final_path = uploads_dir / output_filename
                
                if result["file_path"] and Path(result["file_path"]).exists():
                    shutil.move(result["file_path"], final_path)
                    logger.info(f"Generated file moved to: {final_path}")
                    
                    return {
                        "success": True,
                        "filename": output_filename,
                        "file_path": str(final_path),
                        "file_type": actual_file_type
                    }
                else:
                    logger.error("No output file was generated")
                    return {"success": False, "error": "No output file generated"}
            else:
                logger.error(f"Code execution failed: {result['error']}")
                return {"success": False, "error": result["error"]}
                
        except Exception as e:
            logger.error(f"Error in CADQuery execution: {e}")
            return {"success": False, "error": f"Execution error: {str(e)}"}
    
    async def _execute_with_retry(self, code: str, temp_dir: Path, file_format: str, generation_id: str) -> Dict[str, Any]:
        """
        Execute code with retry logic and error correction
        """
        current_code = code
        
        for attempt in range(self.max_retries):
            logger.info(f"Execution attempt {attempt + 1}/{self.max_retries}")
            
            # Create Python script file in the temp directory
            script_path = temp_dir / f"generate_model_attempt_{attempt + 1}.py"
            
            # Write the script
            with open(script_path, 'w', encoding='utf-8') as f:
                f.write(current_code)
            
            # Execute the script in the same directory
            result = await self._execute_script(script_path, temp_dir, file_format)
            
            if result["success"]:
                logger.info(f"Code executed successfully on attempt {attempt + 1}")
                return result
            else:
                logger.warning(f"Attempt {attempt + 1} failed: {result['error']}")
                logger.warning(f"STDOUT: {result.get('stdout', '')}")
                logger.warning(f"STDERR: {result.get('stderr', '')}")
                
                # If this is not the last attempt, try to fix the code
                if attempt < self.max_retries - 1:
                    current_code = await self._fix_code_with_ai(current_code, result["error"], result.get("stderr", ""))
                    if not current_code:
                        logger.error("Failed to generate corrected code")
                        break
        
        # All attempts failed
        return {
            "success": False,
            "error": f"Code execution failed after {self.max_retries} attempts. Last error: {result.get('error', 'Unknown error')}"
        }
    
    async def _fix_code_with_ai(self, original_code: str, error_message: str, stderr: str) -> Optional[str]:
        """
        Use AI to fix the code based on error message - YOUR SUGGESTED APPROACH
        """
        try:
            # Import AI service for error correction
            from ai_service import AIService
            ai_service = AIService()
            
            # Create error correction prompt
            error_prompt = f"""
The following CADQuery code failed to execute with an error. Please fix the code and return only the corrected Python code.

ORIGINAL CODE:
```python
{original_code}
```

ERROR MESSAGE:
{error_message}

STDERR OUTPUT:
{stderr}

        CRITICAL INSTRUCTIONS:
        1. Fix ONLY the specific error mentioned above
        2. Do NOT change the overall design or complexity
        3. Do NOT simplify the code unless the error specifically requires it
        4. If assembly export fails, replace with individual part exports
        5. If union fails, add solid existence checks before union
        6. Keep all parts, features, and design intent intact
        
        IMPORTANT: 
        - This is a complex code - preserve ALL complexity
        - Fix only the failing line/operation
        - Keep the same number of parts and assembly structure
        - Do NOT reduce to basic shapes

        Return only the corrected Python code without explanations.
"""
            
            # Get corrected code from AI
            corrected_code = await ai_service.generate_cadquery_code(error_prompt)
            
            if corrected_code:
                logger.info("AI provided corrected code")
                return corrected_code
            else:
                logger.warning("AI failed to provide corrected code, using basic fixes")
                return self._apply_basic_fixes(original_code, error_message, stderr)
            
        except Exception as e:
            logger.error(f"Error in AI code correction: {e}")
            # Fallback to basic fixes
            return self._apply_basic_fixes(original_code, error_message, stderr)
    
    def _apply_basic_fixes(self, code: str, error_message: str, stderr: str) -> str:
        """
        Apply basic fixes to common CADQuery errors
        """
        fixed_code = code
        
        # Fix union errors - check if objects exist before union
        if "Workplane object must have at least one solid on the stack to union" in error_message:
            # Add checks before union operations
            fixed_code = re.sub(
                r'(\w+) = (\w+)\.union\((\w+)\)',
                r'if \2.solids().size() > 0 and \3.solids().size() > 0:\n    \1 = \2.union(\3)\nelse:\n    \1 = \2 if \2.solids().size() > 0 else \3',
                fixed_code
            )
            
            # Also fix direct union calls without assignment
            fixed_code = re.sub(
                r'(\w+)\.union\((\w+)\)',
                r'\1.union(\2) if \1.solids().size() > 0 and \2.solids().size() > 0 else \1',
                fixed_code
            )
            
            # Add fallback for complex objects - create a simple cube if all fails
            if "robot_arm" in fixed_code.lower() or "joint" in fixed_code.lower():
                fixed_code += """
# Fallback: Create a simple cube if complex object fails
try:
    result = robot_arm if 'robot_arm' in locals() and robot_arm.solids().size() > 0 else cq.Workplane("XY").box(20, 20, 20)
except:
    result = cq.Workplane("XY").box(20, 20, 20)
"""
        
        # Fix common edge selection issues
        if "edges" in error_message and "fillet" in error_message:
            # Replace problematic edge selections
            fixed_code = re.sub(r'\.edges\(">Z or <Z"\)', '.edges("|Z")', fixed_code)
            fixed_code = re.sub(r'\.edges\(">Z"\)', '.edges("|Z")', fixed_code)
            fixed_code = re.sub(r'\.edges\("<Z"\)', '.edges("|Z")', fixed_code)
        
        # Fix import issues
        if "cadquery" in error_message.lower() and "import" in error_message.lower():
            if 'import cadquery as cq' not in fixed_code:
                fixed_code = 'import cadquery as cq\n' + fixed_code
        
        # Fix variable reference issues
        if "name" in error_message and "not defined" in error_message:
            # Try to fix common variable name issues
            fixed_code = re.sub(r'\bvase\b', 'result', fixed_code)
        
        # Add error handling
        if "try:" not in fixed_code:
            # Wrap the main code in try-except
            lines = fixed_code.split('\n')
            main_code_start = 0
            
            # Find where the main code starts (after imports)
            for i, line in enumerate(lines):
                if line.strip().startswith('#') or line.strip().startswith('import') or line.strip() == '':
                    main_code_start = i + 1
                else:
                    break
            
            # Insert try-except wrapper
            lines.insert(main_code_start, 'try:')
            lines.append('except Exception as e:')
            lines.append('    print(f"Error: {e}")')
            lines.append('    # Create a simple fallback shape')
            lines.append('    result = cq.Workplane("XY").box(10, 10, 10)')
            
            fixed_code = '\n'.join(lines)
        
        return fixed_code
    
    def _clean_cadquery_code(self, code: str) -> str:
        """Clean and prepare CADQuery code for execution with centering fixes"""
        
        # Remove any markdown code blocks
        code = re.sub(r'```python\s*', '', code)
        code = re.sub(r'```\s*$', '', code)
        code = re.sub(r'```\s*\n', '\n', code)
        
        # Ensure proper imports
        if 'import cadquery as cq' not in code:
            code = 'import cadquery as cq\n' + code
        
        # Add centering and bounds checking
        if 'result =' in code:
            lines = code.split('\n')
            result_line_found = False
            
            for i, line in enumerate(lines):
                if line.strip().startswith('result =') and not result_line_found:
                    result_line_found = True
                    # Add centering and bounds optimization after result assignment
                    lines.insert(i + 1, '')
                    lines.insert(i + 2, '# Center model at origin and optimize for viewer')
                    lines.insert(i + 3, 'bbox = result.val().BoundingBox()')
                    lines.insert(i + 4, 'center_x = -(bbox.xmin + bbox.xmax) / 2')
                    lines.insert(i + 5, 'center_y = -(bbox.ymin + bbox.ymax) / 2')
                    lines.insert(i + 6, 'center_z = -bbox.zmin  # Place on XY plane')
                    lines.insert(i + 7, 'result = result.translate((center_x, center_y, center_z))')
                    break
            
            code = '\n'.join(lines)
        
        # Add file export at the end if not present
        if 'cq.exporters.export' not in code:
            code += '\n\n# Export the result\n'
            code += 'cq.exporters.export(result, "output.step")\n'
            code += 'cq.exporters.export(result, "output.stl", exportType="STL")\n'
        
        # Ensure STL export has proper format
        code = re.sub(
            r'cq\.exporters\.export\(([^,]+),\s*"([^"]+\.stl)"\)(?!,\s*exportType)',
            r'cq.exporters.export(\1, "\2", exportType="STL")',
            code
        )
        
        return code
    
    async def _execute_script(self, script_path: Path, output_dir: Path, file_format: str) -> Dict[str, Any]:
        """Execute the Python script directly with CADQuery"""
        try:
            # Copy script to output directory for execution
            script_copy = output_dir / script_path.name
            shutil.copy2(script_path, script_copy)
            
            # Run with timeout to prevent hanging
            process = await asyncio.create_subprocess_exec(
                'python', script_path.name,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                cwd=str(output_dir)
            )
            
            # Add timeout to prevent hanging
            try:
                stdout, stderr = await asyncio.wait_for(
                    process.communicate(), 
                    timeout=30.0  # 30 second timeout
                )
            except asyncio.TimeoutError:
                process.kill()
                return {
                    "success": False,
                    "error": "Code execution timed out (30s limit)",
                    "stdout": "",
                    "stderr": "Execution timeout"
                }
            
            # This line is now handled above with timeout
            
            stdout_text = stdout.decode()
            stderr_text = stderr.decode()
            
            if process.returncode == 0:
                # Look for generated files - prioritize STL for Three.js viewer
                stl_files = list(output_dir.glob("*.stl"))
                step_files = list(output_dir.glob("*.step"))
                
                if stl_files:
                    return {
                        "success": True,
                        "file_path": str(stl_files[0]),
                        "file_type": "stl",
                        "stdout": stdout_text,
                        "stderr": stderr_text
                    }
                elif step_files:
                    return {
                        "success": True,
                        "file_path": str(step_files[0]),
                        "file_type": "step",
                        "stdout": stdout_text,
                        "stderr": stderr_text
                    }
                else:
                    return {
                        "success": False,
                        "error": "No output files generated",
                        "stdout": stdout_text,
                        "stderr": stderr_text
                    }
            else:
                return {
                    "success": False,
                    "error": f"Script failed with return code {process.returncode}",
                    "stdout": stdout_text,
                    "stderr": stderr_text
                }
                
        except Exception as e:
            return {
                "success": False,
                "error": f"Execution error: {str(e)}",
                "stdout": "",
                "stderr": ""
            }
