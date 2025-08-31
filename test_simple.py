#!/usr/bin/env python3
"""
Simple test script for the CADQuery system
"""

import asyncio
import os
import sys
from pathlib import Path

# Add the backend directory to Python path
sys.path.insert(0, str(Path(__file__).parent / "backend"))

from simple_cadquery_service import SimpleCADQueryService

async def test_simple_cadquery():
    """Test the simple CADQuery service"""
    print("🧪 Testing Simple CADQuery Service...")
    
    try:
        service = SimpleCADQueryService()
        
        # Test code validation
        valid_code = """
import cadquery as cq

result = cq.Workplane("XY").box(10, 10, 5)
cq.exporters.export(result, "test.step")
"""
        
        validated = service._validate_and_sanitize_code(valid_code)
        if validated:
            print("✅ Code validation working")
        else:
            print("❌ Code validation failed")
            return False
        
        # Test code execution
        result = await service.execute_cadquery_code(
            valid_code, "test_generation", "step"
        )
        
        if result["success"]:
            print("✅ Code execution successful")
            print(f"Generated file: {result['filename']}")
            return True
        else:
            print(f"❌ Code execution failed: {result['error']}")
            return False
            
    except Exception as e:
        print(f"❌ Test error: {e}")
        return False

async def main():
    """Main test function"""
    print("🚀 Testing CADQuery System...\n")
    
    success = await test_simple_cadquery()
    
    if success:
        print("\n🎉 All tests passed! System is ready.")
        print("\n📝 Next steps:")
        print("1. Set your ANTHROPIC_API_KEY in backend/.env")
        print("2. The backend should be running at http://localhost:8000")
        print("3. The frontend should be running at http://localhost:3000")
        print("4. Open http://localhost:3000 in your browser to test!")
        return True
    else:
        print("\n⚠️  Tests failed. Check the errors above.")
        return False

if __name__ == "__main__":
    success = asyncio.run(main())
    sys.exit(0 if success else 1)
