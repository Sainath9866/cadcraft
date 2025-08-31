#!/usr/bin/env python3
"""
Setup script for CADQuery 3D Model Generator
"""

import asyncio
import os
import sys
from pathlib import Path

# Add the current directory to Python path
sys.path.insert(0, str(Path(__file__).parent))

from cadquery_service import CADQueryService

async def main():
    """Main setup function"""
    print("🚀 Setting up CADQuery 3D Model Generator...")
    
    # Check if Docker is available
    try:
        import subprocess
        result = subprocess.run(['docker', '--version'], capture_output=True, text=True)
        if result.returncode != 0:
            print("❌ Docker is not installed or not running")
            print("Please install Docker and ensure it's running")
            return False
        print("✅ Docker is available")
    except FileNotFoundError:
        print("❌ Docker is not installed")
        print("Please install Docker first")
        return False
    
    # Check environment variables
    if not os.getenv("ANTHROPIC_API_KEY"):
        print("⚠️  ANTHROPIC_API_KEY not set")
        print("Please set your Anthropic API key in the environment")
        print("You can create a .env file with: ANTHROPIC_API_KEY=your_key_here")
        return False
    print("✅ Anthropic API key is configured")
    
    # Build Docker image
    print("🔨 Building CADQuery Docker image...")
    cadquery_service = CADQueryService()
    success = await cadquery_service.build_docker_image()
    
    if success:
        print("✅ Docker image built successfully")
        print("🎉 Setup complete! You can now run the application")
        return True
    else:
        print("❌ Failed to build Docker image")
        print("Please check the error messages above")
        return False

if __name__ == "__main__":
    success = asyncio.run(main())
    sys.exit(0 if success else 1)
