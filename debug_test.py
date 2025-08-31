#!/usr/bin/env python3
"""
Debug test for CADQuery
"""

import asyncio
import tempfile
import subprocess
from pathlib import Path

async def test_cadquery_directly():
    """Test CADQuery directly"""
    print("🧪 Testing CADQuery directly...")
    
    # Create a simple test file
    test_code = """
import cadquery as cq

result = cq.Workplane("XY").box(10, 10, 5)
cq.exporters.export(result, "test.step")
print("CADQuery test completed successfully!")
"""
    
    # Write to temp file
    with tempfile.NamedTemporaryFile(mode='w', suffix='.py', delete=False) as f:
        f.write(test_code)
        temp_file = f.name
    
    try:
        print(f"Running: python {temp_file}")
        
        # Run the test
        process = await asyncio.create_subprocess_exec(
            "python", temp_file,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE
        )
        
        stdout, stderr = await process.communicate()
        
        print(f"Return code: {process.returncode}")
        print(f"STDOUT: {stdout.decode()}")
        print(f"STDERR: {stderr.decode()}")
        
        # Check if file was created
        test_file = Path("test.step")
        if test_file.exists():
            print(f"✅ Test file created: {test_file} ({test_file.stat().st_size} bytes)")
            return True
        else:
            print("❌ Test file not created")
            return False
            
    except Exception as e:
        print(f"❌ Error: {e}")
        return False
    finally:
        # Clean up
        Path(temp_file).unlink(missing_ok=True)

async def main():
    success = await test_cadquery_directly()
    if success:
        print("\n🎉 CADQuery is working!")
    else:
        print("\n❌ CADQuery test failed")

if __name__ == "__main__":
    asyncio.run(main())
