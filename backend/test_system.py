#!/usr/bin/env python3
"""
Test script for CADQuery 3D Model Generator
"""

import asyncio
import os
import sys
from pathlib import Path

# Add the current directory to Python path
sys.path.insert(0, str(Path(__file__).parent))

from ai_service import AIService
from cadquery_service import CADQueryService

async def test_ai_service():
    """Test AI service"""
    print("🤖 Testing AI Service...")
    
    if not os.getenv("ANTHROPIC_API_KEY"):
        print("❌ ANTHROPIC_API_KEY not set")
        return False
    
    try:
        ai_service = AIService()
        code = await ai_service.generate_cadquery_code("Create a simple 10x10x5mm box")
        
        if code and "import cadquery" in code:
            print("✅ AI Service working correctly")
            return True
        else:
            print("❌ AI Service failed to generate valid code")
            return False
    except Exception as e:
        print(f"❌ AI Service error: {e}")
        return False

async def test_cadquery_service():
    """Test CADQuery service"""
    print("🔧 Testing CADQuery Service...")
    
    try:
        cadquery_service = CADQueryService()
        
        # Test code validation
        valid_code = """
import cadquery as cq

result = cq.Workplane("XY").box(10, 10, 5)
cq.exporters.export(result, "test.step")
"""
        
        validated = cadquery_service._validate_and_sanitize_code(valid_code)
        if validated:
            print("✅ Code validation working")
        else:
            print("❌ Code validation failed")
            return False
        
        # Test Docker image availability
        import subprocess
        result = subprocess.run(['docker', 'images', '-q', 'cadquery-executor'], 
                              capture_output=True, text=True)
        if result.stdout.strip():
            print("✅ Docker image available")
            return True
        else:
            print("❌ Docker image not found. Run setup.py first")
            return False
            
    except Exception as e:
        print(f"❌ CADQuery Service error: {e}")
        return False

async def test_full_workflow():
    """Test the complete workflow"""
    print("🔄 Testing full workflow...")
    
    try:
        # Generate code
        ai_service = AIService()
        code = await ai_service.generate_cadquery_code("Create a simple 5x5x2mm box")
        
        if not code:
            print("❌ Failed to generate code")
            return False
        
        # Execute code
        cadquery_service = CADQueryService()
        result = await cadquery_service.execute_cadquery_code(
            code, "test_generation", "step"
        )
        
        if result["success"]:
            print("✅ Full workflow test successful")
            print(f"Generated file: {result['filename']}")
            return True
        else:
            print(f"❌ Workflow failed: {result['error']}")
            return False
            
    except Exception as e:
        print(f"❌ Workflow error: {e}")
        return False

async def main():
    """Main test function"""
    print("🧪 Running system tests...\n")
    
    tests = [
        ("AI Service", test_ai_service),
        ("CADQuery Service", test_cadquery_service),
        ("Full Workflow", test_full_workflow),
    ]
    
    results = []
    for test_name, test_func in tests:
        print(f"\n--- {test_name} ---")
        try:
            result = await test_func()
            results.append((test_name, result))
        except Exception as e:
            print(f"❌ {test_name} crashed: {e}")
            results.append((test_name, False))
    
    # Summary
    print("\n" + "="*50)
    print("📊 Test Results Summary:")
    print("="*50)
    
    passed = 0
    for test_name, result in results:
        status = "✅ PASS" if result else "❌ FAIL"
        print(f"{test_name}: {status}")
        if result:
            passed += 1
    
    print(f"\nPassed: {passed}/{len(results)}")
    
    if passed == len(results):
        print("🎉 All tests passed! System is ready.")
        return True
    else:
        print("⚠️  Some tests failed. Check the errors above.")
        return False

if __name__ == "__main__":
    success = asyncio.run(main())
    sys.exit(0 if success else 1)
