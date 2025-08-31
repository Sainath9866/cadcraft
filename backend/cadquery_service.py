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

class CADQueryService:
    def __init__(self):
        self.temp_dir = Path("temp_cadquery")
        self.temp_dir.mkdir(exist_ok=True)
        self.docker_image = "cadquery-executor"
        self.max_execution_time = 30  # seconds
        self.max_memory = "512m"
        
    async def execute_cadquery_code(self, code: str, generation_id: str, file_format: str = "step") -> Dict[str, Any]:
        """
        Execute CADQuery code in a secure Docker container
        """
        try:
            # Validate and sanitize the code
            validated_code = self._validate_and_sanitize_code(code)
            if not validated_code:
                return {"success": False, "error": "Invalid or unsafe code detected"}
            
            # Create temporary files
            temp_dir = self.temp_dir / generation_id
            temp_dir.mkdir(exist_ok=True)
            
            # Write code to file
            code_file = temp_dir / "model.py"
            with open(code_file, 'w') as f:
                f.write(validated_code)
            
            # Generate output filename
            output_filename = f"model_{generation_id}.{file_format}"
            output_path = temp_dir / output_filename
            
            # Execute in Docker container
            result = await self._execute_in_docker(
                code_file, 
                output_path, 
                generation_id
            )
            
            if result["success"]:
                # Move file to uploads directory
                uploads_dir = Path("uploads")
                uploads_dir.mkdir(exist_ok=True)
                final_path = uploads_dir / output_filename
                shutil.move(str(output_path), str(final_path))
                
                # Cleanup temp directory
                shutil.rmtree(temp_dir, ignore_errors=True)
                
                return {
                    "success": True,
                    "filename": output_filename,
                    "file_path": str(final_path)
                }
            else:
                # Cleanup on failure
                shutil.rmtree(temp_dir, ignore_errors=True)
                return result
                
        except Exception as e:
            logger.error(f"Error executing CADQuery code: {e}")
            return {"success": False, "error": f"Execution error: {str(e)}"}
    
    def _validate_and_sanitize_code(self, code: str) -> Optional[str]:
        """
        Validate and sanitize CADQuery code for security
        """
        try:
            # Remove any potential security risks
            dangerous_patterns = [
                r'import\s+os\s*$',
                r'import\s+subprocess\s*$',
                r'import\s+sys\s*$',
                r'import\s+shutil\s*$',
                r'import\s+urllib\s*$',
                r'import\s+requests\s*$',
                r'import\s+http\s*$',
                r'import\s+socket\s*$',
                r'import\s+multiprocessing\s*$',
                r'import\s+threading\s*$',
                r'__import__\s*\(',
                r'exec\s*\(',
                r'eval\s*\(',
                r'open\s*\(',
                r'file\s*\(',
                r'input\s*\(',
                r'raw_input\s*\(',
                r'compile\s*\(',
                r'reload\s*\(',
                r'getattr\s*\(',
                r'setattr\s*\(',
                r'delattr\s*\(',
                r'hasattr\s*\(',
                r'globals\s*\(',
                r'locals\s*\(',
                r'vars\s*\(',
                r'dir\s*\(',
                r'help\s*\(',
            ]
            
            for pattern in dangerous_patterns:
                if re.search(pattern, code, re.MULTILINE | re.IGNORECASE):
                    logger.warning(f"Dangerous pattern detected: {pattern}")
                    return None
            
            # Ensure required imports are present
            if "import cadquery" not in code:
                code = "import cadquery as cq\n" + code
            
            # Ensure proper export is present
            if "cq.exporters.export" not in code and "export" not in code.lower():
                # Add default export if missing
                code += '\n\n# Export the result\ncq.exporters.export(result, "output.step")\n'
            
            # Validate CADQuery syntax
            if not self._validate_cadquery_syntax(code):
                return None
            
            return code
            
        except Exception as e:
            logger.error(f"Error validating code: {e}")
            return None
    
    def _validate_cadquery_syntax(self, code: str) -> bool:
        """
        Basic syntax validation for CADQuery code
        """
        try:
            # Check for basic CADQuery patterns
            required_patterns = [
                r'cq\.Workplane',
                r'\.(box|cylinder|extrude|cut|union|intersect)',
            ]
            
            for pattern in required_patterns:
                if not re.search(pattern, code):
                    logger.warning(f"Missing required CADQuery pattern: {pattern}")
                    return False
            
            # Check for proper variable assignment
            if "result" not in code and "=" not in code:
                logger.warning("No result variable or assignment found")
                return False
            
            return True
            
        except Exception as e:
            logger.error(f"Error validating CADQuery syntax: {e}")
            return False
    
    async def _execute_in_docker(self, code_file: Path, output_path: Path, generation_id: str) -> Dict[str, Any]:
        """
        Execute CADQuery code in Docker container with security constraints
        """
        try:
            # Build Docker command with security constraints
            docker_cmd = [
                "docker", "run",
                "--rm",  # Remove container after execution
                "--network=none",  # No network access
                "--memory=" + self.max_memory,  # Memory limit
                "--cpus=1",  # CPU limit
                "--read-only",  # Read-only filesystem
                "--tmpfs=/tmp:rw,size=100m",  # Temporary filesystem
                "--user=1000:1000",  # Non-root user
                "-v", f"{code_file.absolute()}:/app/model.py:ro",  # Mount code file
                "-v", f"{output_path.parent.absolute()}:/app/output:rw",  # Mount output directory
                self.docker_image,
                "python", "/app/model.py"
            ]
            
            # Execute with timeout
            process = await asyncio.create_subprocess_exec(
                *docker_cmd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                cwd=str(code_file.parent)
            )
            
            try:
                stdout, stderr = await asyncio.wait_for(
                    process.communicate(), 
                    timeout=self.max_execution_time
                )
                
                stdout_str = stdout.decode('utf-8')
                stderr_str = stderr.decode('utf-8')
                
                # Check if output file was created
                if output_path.exists() and output_path.stat().st_size > 0:
                    return {
                        "success": True,
                        "stdout": stdout_str,
                        "stderr": stderr_str
                    }
                else:
                    return {
                        "success": False,
                        "error": f"Code execution failed. STDOUT: {stdout_str}, STDERR: {stderr_str}"
                    }
                    
            except asyncio.TimeoutError:
                process.kill()
                return {
                    "success": False,
                    "error": f"Code execution timed out after {self.max_execution_time} seconds"
                }
                
        except Exception as e:
            logger.error(f"Error executing in Docker: {e}")
            return {
                "success": False,
                "error": f"Docker execution error: {str(e)}"
            }
    
    async def build_docker_image(self) -> bool:
        """
        Build the Docker image for CADQuery execution
        """
        try:
            # Create Dockerfile content
            dockerfile_content = """
FROM python:3.11-slim

# Install system dependencies
RUN apt-get update && apt-get install -y \\
    build-essential \\
    libgl1-mesa-glx \\
    libglib2.0-0 \\
    libxrender1 \\
    libxext6 \\
    libfontconfig1 \\
    libfreetype6 \\
    && rm -rf /var/lib/apt/lists/*

# Create non-root user
RUN useradd -m -u 1000 cadquery_user

# Set working directory
WORKDIR /app

# Install Python dependencies
RUN pip install --no-cache-dir \\
    cadquery \\
    numpy \\
    scipy

# Create output directory
RUN mkdir -p /app/output && chown cadquery_user:cadquery_user /app/output

# Switch to non-root user
USER cadquery_user

# Default command
CMD ["python", "-c", "print('CADQuery executor ready')"]
"""
            
            # Write Dockerfile
            dockerfile_path = Path("Dockerfile.cadquery")
            with open(dockerfile_path, 'w') as f:
                f.write(dockerfile_content)
            
            # Build Docker image
            build_cmd = [
                "docker", "build",
                "-f", str(dockerfile_path),
                "-t", self.docker_image,
                "."
            ]
            
            process = await asyncio.create_subprocess_exec(
                *build_cmd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE
            )
            
            stdout, stderr = await process.communicate()
            
            if process.returncode == 0:
                logger.info("Docker image built successfully")
                # Clean up Dockerfile
                dockerfile_path.unlink()
                return True
            else:
                logger.error(f"Docker build failed: {stderr.decode()}")
                return False
                
        except Exception as e:
            logger.error(f"Error building Docker image: {e}")
            return False
    
    def cleanup_old_files(self, max_age_hours: int = 24):
        """
        Clean up old generated files
        """
        try:
            uploads_dir = Path("uploads")
            if not uploads_dir.exists():
                return
            
            current_time = asyncio.get_event_loop().time()
            max_age_seconds = max_age_hours * 3600
            
            for file_path in uploads_dir.iterdir():
                if file_path.is_file():
                    file_age = current_time - file_path.stat().st_mtime
                    if file_age > max_age_seconds:
                        file_path.unlink()
                        logger.info(f"Cleaned up old file: {file_path}")
                        
        except Exception as e:
            logger.error(f"Error cleaning up files: {e}")
