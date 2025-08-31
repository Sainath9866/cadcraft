# CADQuery 3D Model Generator

An AI-powered 3D model generation system that uses CADQuery to create parametric CAD models from natural language descriptions.

## Features

- **AI-Powered Generation**: Uses Claude 3.5 Sonnet or Gemini 1.5 Flash to generate CADQuery code from descriptions
- **Secure Execution**: Runs AI-generated code in isolated Docker containers with security constraints
- **Real-time Updates**: Server-sent events for live generation progress
- **Multiple Formats**: Supports STEP and STL file exports
- **Modern UI**: Next.js frontend with dark/light theme support
- **Robust Error Handling**: Comprehensive validation and fallback mechanisms

## Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Next.js       │    │   FastAPI       │    │   Docker        │
│   Frontend      │◄──►│   Backend       │◄──►│   Container     │
│                 │    │                 │    │   (CADQuery)    │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         │                       │                       │
         ▼                       ▼                       ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Vercel        │    │   Render        │    │   File Storage  │
│   Deployment    │    │   Deployment    │    │   (.step/.stl)  │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

## Quick Start

### Prerequisites

- Docker and Docker Compose
- Python 3.11+
- Node.js 18+
- Anthropic API key

### Backend Setup

1. **Clone and navigate to backend:**
   ```bash
   cd backend
   ```

2. **Install dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

3. **Set up environment:**
   ```bash
   cp env.example .env
   # Edit .env and add your API key (either ANTHROPIC_API_KEY or GEMINI_API_KEY)
   ```

4. **Build Docker image for CADQuery execution:**
   ```bash
   python -c "from cadquery_service import CADQueryService; import asyncio; asyncio.run(CADQueryService().build_docker_image())"
   ```

5. **Run the backend:**
   ```bash
   python main.py
   ```

### Frontend Setup

1. **Navigate to frontend:**
   ```bash
   cd frontend
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Set up environment:**
   ```bash
   cp env.example .env.local
   # Edit .env.local and set NEXT_PUBLIC_API_URL
   ```

4. **Run the frontend:**
   ```bash
   npm run dev
   ```

## Usage

1. **Open the application** at `http://localhost:3000`
2. **Describe your 3D model** in the text area (e.g., "Create a gear with 20 teeth, 50mm diameter")
3. **Click Generate Model** and watch the real-time progress
4. **Download the generated file** (.step or .stl format)

## Example Descriptions

- "Create a bracket with a 50x20x5mm base and a 5mm hole in the center"
- "Create a gear with 20 teeth, 50mm diameter, and 10mm thickness"
- "Create a 100x50x30mm box with 5mm rounded corners"
- "Create a cylinder with 30mm diameter, 20mm height, and a 10mm hole through the center"
- "Create an L-shaped bracket with 40mm arms, 5mm thickness, and mounting holes"

## Security Features

- **Code Validation**: Validates CADQuery syntax and blocks dangerous operations
- **Docker Isolation**: Runs code in containers with no network access
- **Resource Limits**: CPU, memory, and execution time constraints
- **Non-root Execution**: Runs as unprivileged user
- **Read-only Filesystem**: Prevents file system modifications

## API Endpoints

### POST `/api/create-model`
Create a 3D model from description.

**Request:**
```json
{
  "description": "Create a gear with 20 teeth, 50mm diameter",
  "file_format": "step"
}
```

**Response:**
```json
{
  "generation_id": "uuid",
  "status": "completed",
  "message": "Model generated successfully",
  "file_url": "/files/model_uuid.step",
  "filename": "model_uuid.step",
  "cadquery_code": "import cadquery as cq\n..."
}
```

### GET `/api/stream/{generation_id}`
Stream real-time updates for model generation (Server-Sent Events).

### GET `/api/status/{generation_id}`
Get current status of a generation.

### GET `/api/examples`
Get example descriptions for inspiration.

## Deployment

### Backend (Render)

1. **Connect your repository** to Render
2. **Set environment variables:**
   - `ANTHROPIC_API_KEY`: Your Anthropic API key (or `GEMINI_API_KEY` for Gemini)
   - `DEBUG`: False
   - `LOG_LEVEL`: INFO
3. **Deploy** using the provided `render.yaml`

### Frontend (Vercel)

1. **Connect your repository** to Vercel
2. **Set environment variables:**
   - `NEXT_PUBLIC_API_URL`: Your backend URL
3. **Deploy** using the provided `vercel.json`

## Development

### Project Structure

```
CadCraft/
├── backend/
│   ├── main.py              # FastAPI application
│   ├── ai_service.py        # Anthropic API integration
│   ├── cadquery_service.py  # CADQuery execution service
│   ├── models.py            # Pydantic models
│   ├── requirements.txt     # Python dependencies
│   ├── Dockerfile          # Backend container
│   └── render.yaml         # Render deployment config
├── frontend/
│   ├── app/                # Next.js app directory
│   ├── package.json        # Node.js dependencies
│   ├── next.config.js      # Next.js configuration
│   ├── tailwind.config.js  # Tailwind CSS config
│   └── vercel.json         # Vercel deployment config
└── README.md
```

### Adding New Features

1. **Backend**: Add new endpoints in `main.py`
2. **AI Service**: Extend prompts in `ai_service.py`
3. **CADQuery Service**: Add new validation rules in `cadquery_service.py`
4. **Frontend**: Add new components in `app/components/`

## Troubleshooting

### Common Issues

1. **Docker build fails:**
   - Ensure Docker is running
   - Check system dependencies are installed
   - Verify Python version compatibility

2. **CADQuery execution fails:**
   - Check code validation logs
   - Verify geometry constraints
   - Review Docker container logs

3. **API connection issues:**
   - Verify environment variables
   - Check CORS configuration
   - Ensure backend is running

### Logs

- **Backend logs**: Check console output or Render logs
- **Docker logs**: Use `docker logs <container_id>`
- **Frontend logs**: Check browser console

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

MIT License - see LICENSE file for details.

## Support

For issues and questions:
- Create an issue on GitHub
- Check the troubleshooting section
- Review the API documentation
