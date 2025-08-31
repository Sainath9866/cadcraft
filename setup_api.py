#!/usr/bin/env python3
"""
Setup script for API configuration
"""

import os
from pathlib import Path

def setup_api_key():
    """Interactive setup for API key"""
    print("🔑 API Key Setup")
    print("=" * 50)
    print("This system supports both Claude and Gemini APIs.")
    print("Claude provides better code generation but costs more.")
    print("Gemini is free and good for testing.")
    print()
    
    # Check if .env already exists
    env_file = Path("backend/.env")
    if env_file.exists():
        print("⚠️  backend/.env already exists")
        overwrite = input("Do you want to overwrite it? (y/N): ").lower().strip()
        if overwrite != 'y':
            print("Setup cancelled.")
            return
    
    print("Choose your API:")
    print("1. Gemini (Free, good for testing)")
    print("2. Claude (Better quality, paid)")
    print("3. Skip (I'll set it up manually)")
    
    choice = input("Enter your choice (1-3): ").strip()
    
    if choice == "1":
        api_key = input("Enter your Gemini API key: ").strip()
        if api_key:
            create_env_file("GEMINI_API_KEY", api_key)
            print("✅ Gemini API key configured!")
        else:
            print("❌ No API key provided")
    
    elif choice == "2":
        api_key = input("Enter your Claude API key: ").strip()
        if api_key:
            create_env_file("ANTHROPIC_API_KEY", api_key)
            print("✅ Claude API key configured!")
        else:
            print("❌ No API key provided")
    
    elif choice == "3":
        print("📝 Manual setup:")
        print("1. Copy backend/env.example to backend/.env")
        print("2. Edit backend/.env and add your API key")
        print("3. Either set ANTHROPIC_API_KEY or GEMINI_API_KEY")
    
    else:
        print("❌ Invalid choice")

def create_env_file(key_name, api_key):
    """Create .env file with API key"""
    env_content = f"""# AI API Configuration
{key_name}={api_key}

# Application Configuration
DEBUG=True
LOG_LEVEL=INFO

# Docker Configuration
DOCKER_IMAGE_NAME=cadquery-executor
MAX_EXECUTION_TIME=30
MAX_MEMORY_LIMIT=512m

# File Management
MAX_FILE_AGE_HOURS=24
UPLOAD_DIR=uploads
TEMP_DIR=temp_cadquery
"""
    
    env_file = Path("backend/.env")
    env_file.parent.mkdir(exist_ok=True)
    
    with open(env_file, 'w') as f:
        f.write(env_content)
    
    print(f"📁 Created {env_file}")

def main():
    """Main setup function"""
    print("🚀 CADQuery 3D Model Generator - API Setup")
    print("=" * 50)
    
    # Check if we're in the right directory
    if not Path("backend").exists():
        print("❌ Please run this script from the project root directory")
        return
    
    setup_api_key()
    
    print("\n🎉 Setup complete!")
    print("\n📝 Next steps:")
    print("1. Start the backend: cd backend && python main.py")
    print("2. Start the frontend: cd frontend && npm run dev")
    print("3. Open http://localhost:3000 in your browser")

if __name__ == "__main__":
    main()
