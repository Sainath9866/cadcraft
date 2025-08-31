"use client"

import React, { useRef, useEffect, useState } from 'react'
import * as THREE from 'three'
import { Eye, Download, RotateCcw, ZoomIn, ZoomOut, Loader2 } from 'lucide-react'

interface STLViewerProps {
  fileUrl: string
  filename: string
  onDownload: () => void
}

export default function STLViewer({ fileUrl, filename, onDownload }: STLViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<THREE.Scene | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const meshRef = useRef<THREE.Mesh | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [lastMousePosition, setLastMousePosition] = useState({ x: 0, y: 0 })

  useEffect(() => {
    if (!fileUrl || !canvasRef.current) return

    initThreeJS()
    loadSTLModel(fileUrl)
    
    return () => {
      cleanup()
    }
  }, [fileUrl])

  const initThreeJS = () => {
    if (!canvasRef.current) return

    const canvas = canvasRef.current
    const width = canvas.clientWidth
    const height = canvas.clientHeight

    // Scene
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0xf8fafc)
    sceneRef.current = scene

    // Camera
    const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000)
    camera.position.set(50, 50, 50)
    camera.lookAt(0, 0, 0)
    cameraRef.current = camera

    // Renderer
    const renderer = new THREE.WebGLRenderer({ 
      canvas, 
      antialias: true,
      alpha: true 
    })
    renderer.setSize(width, height)
    renderer.setPixelRatio(window.devicePixelRatio)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    rendererRef.current = renderer

    // Lighting
    const ambientLight = new THREE.AmbientLight(0x404040, 0.6)
    scene.add(ambientLight)

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8)
    directionalLight.position.set(50, 50, 50)
    directionalLight.castShadow = true
    scene.add(directionalLight)

    // Grid
    const gridHelper = new THREE.GridHelper(100, 20, 0x888888, 0xcccccc)
    scene.add(gridHelper)

    // Start render loop
    animate()
  }

  const loadSTLModel = async (url: string) => {
    try {
      setIsLoading(true)
      setError(null)

      // Ensure we have the full URL with the API base
      const fullUrl = url.startsWith('http') ? url : `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}${url}`
      
      // Fetch STL file
      const response = await fetch(fullUrl)
      if (!response.ok) {
        throw new Error(`Failed to load STL file: ${response.statusText}`)
      }

      const arrayBuffer = await response.arrayBuffer()
      
      // Parse STL (basic binary STL parser)
      const geometry = parseSTL(arrayBuffer)
      
      if (!geometry) {
        throw new Error('Failed to parse STL file')
      }

      // Create material
      const material = new THREE.MeshPhongMaterial({ 
        color: 0x3b82f6,
        shininess: 100,
        specular: 0x111111
      })

      // Create mesh
      const mesh = new THREE.Mesh(geometry, material)
      mesh.castShadow = true
      mesh.receiveShadow = true
      meshRef.current = mesh

      if (sceneRef.current) {
        sceneRef.current.add(mesh)
        
        // Center and scale the model
        centerAndScaleModel(mesh)
      }

      setIsLoading(false)
    } catch (err) {
      console.error('Error loading STL:', err)
      setError(err instanceof Error ? err.message : 'Failed to load 3D model')
      setIsLoading(false)
    }
  }

  const parseSTL = (arrayBuffer: ArrayBuffer): THREE.BufferGeometry | null => {
    try {
      // Convert to text to check if it's ASCII
      const text = new TextDecoder().decode(arrayBuffer)
      
      if (text.includes('solid') && text.includes('facet')) {
        // ASCII STL
        return parseASCIISTL(text)
      } else {
        // Binary STL
        return parseBinarySTL(arrayBuffer)
      }
    } catch (err) {
      console.error('Error parsing STL:', err)
      return null
    }
  }

  const parseASCIISTL = (text: string): THREE.BufferGeometry | null => {
    try {
      const lines = text.split('\n')
      const vertices: number[] = []
      const normals: number[] = []
      
      let currentNormal: number[] = []
      let vertexCount = 0
      
      for (const line of lines) {
        const trimmed = line.trim()
        
        if (trimmed.startsWith('facet normal')) {
          // Parse normal vector
          const parts = trimmed.split(/\s+/)
          if (parts.length >= 5) {
            currentNormal = [
              parseFloat(parts[2]),
              parseFloat(parts[3]),
              parseFloat(parts[4])
            ]
          }
        } else if (trimmed.startsWith('vertex')) {
          // Parse vertex
          const parts = trimmed.split(/\s+/)
          if (parts.length >= 4) {
            const x = parseFloat(parts[1])
            const y = parseFloat(parts[2])
            const z = parseFloat(parts[3])
            
            vertices.push(x, y, z)
            normals.push(...currentNormal)
            vertexCount++
          }
        }
      }
      
      if (vertices.length === 0) {
        console.error('No vertices found in ASCII STL')
        return null
      }
      
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
      geometry.computeBoundingBox()
      
      return geometry
    } catch (err) {
      console.error('Error parsing ASCII STL:', err)
      return null
    }
  }

  const parseBinarySTL = (arrayBuffer: ArrayBuffer): THREE.BufferGeometry | null => {
    try {
      const dataView = new DataView(arrayBuffer)
      let offset = 80 // Skip header
      const triangleCount = dataView.getUint32(offset, true)
      offset += 4

      const vertices: number[] = []
      const normals: number[] = []

      for (let i = 0; i < triangleCount; i++) {
        // Normal vector (3 floats)
        const nx = dataView.getFloat32(offset, true)
        const ny = dataView.getFloat32(offset + 4, true)
        const nz = dataView.getFloat32(offset + 8, true)
        offset += 12

        // Three vertices (3 floats each)
        for (let j = 0; j < 3; j++) {
          const x = dataView.getFloat32(offset, true)
          const y = dataView.getFloat32(offset + 4, true)
          const z = dataView.getFloat32(offset + 8, true)
          offset += 12

          vertices.push(x, y, z)
          normals.push(nx, ny, nz)
        }

        // Skip attribute byte count (2 bytes)
        offset += 2
      }

      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
      geometry.computeBoundingBox()

      return geometry
    } catch (err) {
      console.error('Error parsing binary STL:', err)
      return null
    }
  }

  const centerAndScaleModel = (mesh: THREE.Mesh) => {
    const box = new THREE.Box3().setFromObject(mesh)
    const center = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())
    
    // Center the model
    mesh.position.sub(center)
    
    // Scale to fit in view
    const maxDimension = Math.max(size.x, size.y, size.z)
    const scale = 50 / maxDimension
    mesh.scale.setScalar(scale)
  }

  const animate = () => {
    if (!rendererRef.current || !sceneRef.current || !cameraRef.current) return

    requestAnimationFrame(animate)
    rendererRef.current.render(sceneRef.current, cameraRef.current)
  }

  const cleanup = () => {
    if (rendererRef.current) {
      rendererRef.current.dispose()
    }
    if (meshRef.current) {
      meshRef.current.geometry.dispose()
      if (Array.isArray(meshRef.current.material)) {
        meshRef.current.material.forEach(material => material.dispose())
      } else {
        meshRef.current.material.dispose()
      }
    }
  }

  const handleMouseDown = (event: React.MouseEvent) => {
    setIsDragging(true)
    setLastMousePosition({ x: event.clientX, y: event.clientY })
  }

  const handleMouseMove = (event: React.MouseEvent) => {
    if (!isDragging || !meshRef.current) return

    const deltaX = event.clientX - lastMousePosition.x
    const deltaY = event.clientY - lastMousePosition.y

    meshRef.current.rotation.y += deltaX * 0.01
    meshRef.current.rotation.x += deltaY * 0.01

    setLastMousePosition({ x: event.clientX, y: event.clientY })
  }

  const handleMouseUp = () => {
    setIsDragging(false)
  }

  const handleResetView = () => {
    if (cameraRef.current && meshRef.current) {
      cameraRef.current.position.set(50, 50, 50)
      cameraRef.current.lookAt(0, 0, 0)
      meshRef.current.rotation.set(0, 0, 0)
    }
  }

  const handleZoomIn = () => {
    if (cameraRef.current) {
      cameraRef.current.position.multiplyScalar(0.9)
    }
  }

  const handleZoomOut = () => {
    if (cameraRef.current) {
      cameraRef.current.position.multiplyScalar(1.1)
    }
  }

  return (
    <div className="relative w-full h-96 bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 rounded-2xl border-2 border-slate-200 dark:border-slate-700 overflow-hidden">
      {/* 3D Canvas */}
      <canvas
        ref={canvasRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      />

      {/* Loading Overlay */}
      {isLoading && (
        <div className="absolute inset-0 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm flex items-center justify-center">
          <div className="text-center space-y-4">
            <Loader2 className="h-12 w-12 text-blue-500 animate-spin mx-auto" />
            <p className="text-slate-600 dark:text-slate-300 font-medium">Loading 3D Model...</p>
          </div>
        </div>
      )}

      {/* Error Overlay */}
      {error && (
        <div className="absolute inset-0 bg-red-50/90 dark:bg-red-900/20 backdrop-blur-sm flex items-center justify-center">
          <div className="text-center space-y-4">
            <div className="w-12 h-12 bg-red-100 dark:bg-red-900/40 rounded-full flex items-center justify-center mx-auto">
              <Eye className="h-6 w-6 text-red-600 dark:text-red-400" />
            </div>
            <p className="text-red-600 dark:text-red-400 font-medium">{error}</p>
          </div>
        </div>
      )}

      {/* Controls */}
      <div className="absolute top-4 right-4 flex flex-col gap-2">
        <button
          onClick={handleResetView}
          className="p-2 bg-white/80 dark:bg-slate-800/80 backdrop-blur-sm rounded-lg shadow-lg hover:bg-white dark:hover:bg-slate-700 transition-colors"
          title="Reset View"
        >
          <RotateCcw className="h-4 w-4 text-slate-600 dark:text-slate-300" />
        </button>
        <button
          onClick={handleZoomIn}
          className="p-2 bg-white/80 dark:bg-slate-800/80 backdrop-blur-sm rounded-lg shadow-lg hover:bg-white dark:hover:bg-slate-700 transition-colors"
          title="Zoom In"
        >
          <ZoomIn className="h-4 w-4 text-slate-600 dark:text-slate-300" />
        </button>
        <button
          onClick={handleZoomOut}
          className="p-2 bg-white/80 dark:bg-slate-800/80 backdrop-blur-sm rounded-lg shadow-lg hover:bg-white dark:hover:bg-slate-700 transition-colors"
          title="Zoom Out"
        >
          <ZoomOut className="h-4 w-4 text-slate-600 dark:text-slate-300" />
        </button>
      </div>

      {/* Model Info */}
      <div className="absolute bottom-4 left-4 right-4">
        <div className="bg-white/90 dark:bg-slate-800/90 backdrop-blur-sm rounded-lg p-3 shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-slate-800 dark:text-white">{filename}</p>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {isLoading ? 'Loading...' : error ? 'Error' : '3D Model Ready'}
              </p>
            </div>
            <button
              onClick={onDownload}
              className="flex items-center gap-2 px-3 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg transition-colors"
            >
              <Download className="h-4 w-4" />
              <span className="text-sm font-medium">Download</span>
            </button>
          </div>
        </div>
      </div>

      {/* Instructions */}
      {!isLoading && !error && (
        <div className="absolute top-4 left-4">
          <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-sm rounded-lg p-2 shadow-lg">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              🖱️ Drag to rotate • 🔍 Scroll to zoom
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
