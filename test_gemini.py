#!/usr/bin/env python3
"""
Test script for Gemini API integration
"""

import asyncio
import os
import sys
from pathlib import Path

# Add the backend directory to Python path
sys.path.insert(0, str(Path(__file__).parent / "backend"))

from ai_service import AIService

async def test_gemini_api():
    """Test Gemini API integration"""
    print("🤖 Testing Gemini API Integration...")
    
    if not os.getenv("GEMINI_API_KEY"):
        print("❌ GEMINI_API_KEY not set")
        print("Please set your Gemini API key in the environment")
        return False
    
    try:
        ai_service = AIService()
        
        if ai_service.api_type != "gemini":
            print(f"❌ Expected Gemini API, but got: {ai_service.api_type}")
            return False
        
        print("✅ Gemini API service initialized")
        
        # Test code generation
        code = await ai_service.generate_cadquery_code("Create a simple 10x10x5mm box")
        
        if code and "import cadquery" in code:
            print("✅ Gemini API code generation working")
            print(f"Generated code preview: {code[:200]}...")
            return True
        else:
            print("❌ Gemini API failed to generate valid code")
            return False
            
    except Exception as e:
        print(f"❌ Gemini API test error: {e}")
        return False

async def main():
    """Main test function"""
    print("🧪 Testing Gemini API Integration...\n")
    
    success = await test_gemini_api()
    
    if success:
        print("\n🎉 Gemini API integration working!")
        print("\n📝 Next steps:")
        print("1. Set your GEMINI_API_KEY in backend/.env")
        print("2. The backend should be running at http://localhost:8000")
        print("3. The frontend should be running at http://localhost:3000")
        print("4. Open http://localhost:3000 in your browser to test!")
        return True
    else:
        print("\n⚠️  Gemini API test failed. Check the errors above.")
        return False

if __name__ == "__main__":
    success = asyncio.run(main())
    sys.exit(0 if success else 1)
