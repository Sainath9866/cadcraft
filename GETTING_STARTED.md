# Getting Started with CADQuery 3D Model Generator

This guide will help you set up and run the CADQuery 3D Model Generator locally.

## Prerequisites

Before you begin, ensure you have the following installed:

- **Docker** (version 20.10 or higher)
- **Docker Compose** (version 2.0 or higher)
- **Python** (3.11 or higher)
- **Node.js** (18 or higher)
- **Anthropic API Key** (sign up at [anthropic.com](https://anthropic.com))

## Quick Start (Recommended)

### 1. Clone and Setup

```bash
# Clone the repository
git clone <your-repo-url>
cd CadCraft

# Copy environment files
cp backend/env.example backend/.env
cp frontend/env.example frontend/.env.local
```

### 2. Configure Environment

Edit `backend/.env`:
```bash
ANTHROPIC_API_KEY=your_anthropic_api_key_here
DEBUG=True
LOG_LEVEL=INFO
```

Edit `frontend/.env.local`:
```bash
NEXT_PUBLIC_API_URL=http://localhost:8000
```

### 3. Run with Docker Compose

```bash
# Build and start all services
docker-compose up --build

# Or run in background
docker-compose up -d --build
```

This will start:
- Backend API at `http://localhost:8000`
- Frontend at `http://localhost:3000`
- CADQuery executor container

### 4. Test the System

Open your browser and go to `http://localhost:3000`

Try generating a model with this description:
```
Create a simple bracket with a 50x20x5mm base and a 5mm hole in the center
```

## Manual Setup (Alternative)

If you prefer to run services individually:

### Backend Setup

```bash
cd backend

# Install Python dependencies
pip install -r requirements.txt

# Set up environment
export ANTHROPIC_API_KEY=your_api_key_here

# Build Docker image for CADQuery execution
python setup.py

# Run the backend
python main.py
```

### Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Run the frontend
npm run dev
```

## Testing the System

### Automated Tests

Run the test suite to verify everything is working:

```bash
cd backend
python test_system.py
```

This will test:
- AI service connectivity
- CADQuery service functionality
- Docker image availability
- Full workflow execution

### Manual Testing

1. **Health Check**: Visit `http://localhost:8000/health`
2. **API Examples**: Visit `http://localhost:8000/api/examples`
3. **Frontend**: Visit `http://localhost:3000`

## Example Descriptions

Try these example descriptions to test the system:

### Basic Shapes
- "Create a 10x10x5mm cube"
- "Create a cylinder with 20mm diameter and 30mm height"
- "Create a sphere with 25mm radius"

### Mechanical Parts
- "Create a gear with 20 teeth, 50mm diameter, and 10mm thickness"
- "Create an L-shaped bracket with 40mm arms and 5mm thickness"
- "Create a mounting plate with 4 holes in the corners"

### Complex Shapes
- "Create a box with 100x50x30mm dimensions and 5mm rounded corners"
- "Create a cylinder with a 10mm hole through the center"
- "Create a bracket with mounting holes and filleted edges"

## Troubleshooting

### Common Issues

#### 1. Docker Issues
```bash
# Check Docker is running
docker --version
docker ps

# Restart Docker service (Linux/Mac)
sudo systemctl restart docker

# Restart Docker Desktop (Windows/Mac)
```

#### 2. API Key Issues
```bash
# Verify API key is set
echo $ANTHROPIC_API_KEY

# Test API connectivity
curl -H "Authorization: Bearer $ANTHROPIC_API_KEY" \
     https://api.anthropic.com/v1/messages
```

#### 3. Port Conflicts
```bash
# Check what's using the ports
lsof -i :8000  # Backend
lsof -i :3000  # Frontend

# Kill processes if needed
kill -9 <PID>
```

#### 4. CADQuery Execution Fails
```bash
# Check Docker image
docker images | grep cadquery-executor

# Rebuild image if needed
cd backend
python setup.py
```

### Logs and Debugging

#### Backend Logs
```bash
# Docker Compose logs
docker-compose logs backend

# Direct backend logs
cd backend && python main.py
```

#### Frontend Logs
```bash
# Docker Compose logs
docker-compose logs frontend

# Direct frontend logs
cd frontend && npm run dev
```

#### Docker Container Logs
```bash
# List containers
docker ps

# View container logs
docker logs <container_id>
```

## Development

### Project Structure
```
CadCraft/
├── backend/           # FastAPI backend
│   ├── main.py       # Main application
│   ├── ai_service.py # AI integration
│   ├── cadquery_service.py # CADQuery execution
│   └── models.py     # Data models
├── frontend/         # Next.js frontend
│   ├── app/         # App directory
│   └── components/  # React components
└── docker-compose.yml # Development setup
```

### Making Changes

1. **Backend Changes**: Edit files in `backend/` and restart the service
2. **Frontend Changes**: Edit files in `frontend/` and the dev server will hot-reload
3. **Docker Changes**: Rebuild containers with `docker-compose up --build`

### Adding New Features

1. **New API Endpoints**: Add to `backend/main.py`
2. **New AI Prompts**: Modify `backend/ai_service.py`
3. **New UI Components**: Add to `frontend/app/components/`
4. **New CADQuery Features**: Extend `backend/cadquery_service.py`

## Production Deployment

### Backend (Render)
1. Connect your GitHub repository to Render
2. Set environment variables in Render dashboard
3. Deploy using the provided `render.yaml`

### Frontend (Vercel)
1. Connect your GitHub repository to Vercel
2. Set environment variables in Vercel dashboard
3. Deploy using the provided `vercel.json`

## Support

If you encounter issues:

1. Check the troubleshooting section above
2. Review the logs for error messages
3. Ensure all prerequisites are installed
4. Verify environment variables are set correctly
5. Create an issue on GitHub with:
   - Your operating system
   - Error messages
   - Steps to reproduce
   - Log output

## Next Steps

Once you have the system running:

1. **Explore Examples**: Try different model descriptions
2. **Customize Prompts**: Modify AI prompts for better results
3. **Add Features**: Implement new CADQuery operations
4. **Deploy**: Set up production deployment
5. **Contribute**: Submit improvements and bug fixes

Happy 3D modeling! 🎉
