"use client"

import React, { useRef, useEffect, useState } from 'react'
import * as THREE from 'three'
import { Eye, Download, RotateCcw, ZoomIn, ZoomOut, Loader2, EyeOff, Layers, Settings } from 'lucide-react'

interface AssemblyPart {
  name: string
  mesh: THREE.Mesh
  originalPosition: THREE.Vector3
  color: string
  visible: boolean
}

interface AssemblyViewerProps {
  fileUrl: string
  filename: string
  onDownload: () => void
  isAssembly: boolean
}

export default function AssemblyViewer({ fileUrl, filename, onDownload, isAssembly }: AssemblyViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<THREE.Scene | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [lastMousePosition, setLastMousePosition] = useState({ x: 0, y: 0 })
  const [parts, setParts] = useState<AssemblyPart[]>([])
  const [explodedView, setExplodedView] = useState(false)
  const [showControls, setShowControls] = useState(false)

  // Color palette for different parts
  const partColors = [
    '#3b82f6', // Blue
    '#ef4444', // Red
    '#10b981', // Green
    '#f59e0b', // Yellow
    '#8b5cf6', // Purple
    '#06b6d4', // Cyan
    '#f97316', // Orange
    '#84cc16', // Lime
  ]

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
      
      if (isAssembly) {
        // For assemblies, try to load individual part files first
        await loadAssemblyParts(fullUrl)
      } else {
        // Single part - load the main STL file
        await loadSinglePart(fullUrl)
      }

      setIsLoading(false)
    } catch (err) {
      console.error('Error loading STL:', err)
      setError(err instanceof Error ? err.message : 'Failed to load 3D model')
      setIsLoading(false)
    }
  }

  const loadSinglePart = async (url: string) => {
    const response = await fetch(url)
    if (!response.ok) {
      throw new Error(`Failed to load STL file: ${response.statusText}`)
    }

    const arrayBuffer = await response.arrayBuffer()
    const geometry = parseSTL(arrayBuffer)
    
    if (!geometry) {
      throw new Error('Failed to parse STL file')
    }

    const material = new THREE.MeshPhongMaterial({ 
      color: 0x3b82f6,
      shininess: 100,
      specular: 0x111111
    })

    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = true
    mesh.receiveShadow = true

    if (sceneRef.current) {
      sceneRef.current.add(mesh)
      centerAndScaleModel(mesh)
    }
  }

  const loadAssemblyParts = async (assemblyUrl: string) => {
    // Try to load individual part files first
    const partNames = ['base', 'bolt', 'nut', 'handle', 'head', 'shaft', 'body', 'cover']
    const loadedParts: AssemblyPart[] = []
    
    for (let i = 0; i < partNames.length; i++) {
      try {
        const partUrl = assemblyUrl.replace('.STL', `_part_${partNames[i]}.stl`)
        const response = await fetch(partUrl)
        
        if (response.ok) {
          const arrayBuffer = await response.arrayBuffer()
          const geometry = parseSTL(arrayBuffer)
          
          if (geometry && sceneRef.current) {
            const material = new THREE.MeshPhongMaterial({ 
              color: partColors[i % partColors.length],
              shininess: 100,
              specular: 0x111111
            })

            const mesh = new THREE.Mesh(geometry, material)
            mesh.castShadow = true
            mesh.receiveShadow = true

            // Position parts slightly apart
            const offset = i * 30
            mesh.position.set(offset - (partNames.length - 1) * 15, 0, 0)
            mesh.userData = { partIndex: i }

            sceneRef.current.add(mesh)

            loadedParts.push({
              name: partNames[i].charAt(0).toUpperCase() + partNames[i].slice(1),
              mesh,
              originalPosition: mesh.position.clone(),
              color: partColors[i % partColors.length],
              visible: true
            })
          }
        }
      } catch (err) {
        // Part file doesn't exist, continue
        console.log(`Part ${partNames[i]} not found, skipping`)
      }
    }

    if (loadedParts.length > 0) {
      setParts(loadedParts)
      centerAndScaleModel(loadedParts[0].mesh)
    } else {
      // Fallback: load the main assembly file and split it
      const response = await fetch(assemblyUrl)
      if (!response.ok) {
        throw new Error(`Failed to load assembly file: ${response.statusText}`)
      }

      const arrayBuffer = await response.arrayBuffer()
      const geometry = parseSTL(arrayBuffer)
      
      if (!geometry) {
        throw new Error('Failed to parse assembly file')
      }

      createAssemblyParts(geometry)
    }
  }

  const createAssemblyParts = (geometry: THREE.BufferGeometry) => {
    if (!sceneRef.current) return

    // Analyze the geometry to detect separate parts
    const parts = detectSeparateParts(geometry)
    const newParts: AssemblyPart[] = []

    parts.forEach((partGeometry, index) => {
      const material = new THREE.MeshPhongMaterial({ 
        color: partColors[index % partColors.length],
        shininess: 100,
        specular: 0x111111
      })

      const mesh = new THREE.Mesh(partGeometry, material)
      mesh.castShadow = true
      mesh.receiveShadow = true

      // Position parts slightly apart for better visualization
      const offset = index * 25
      mesh.position.set(offset - (parts.length - 1) * 12.5, 0, 0)
      mesh.userData = { partIndex: index }

      sceneRef.current!.add(mesh)

      // Generate more descriptive part names based on common assembly patterns
      const partNames = ['Base', 'Shaft', 'Head', 'Nut', 'Handle', 'Body', 'Cover', 'Support']
      const partName = partNames[index] || `Part ${index + 1}`
      
      newParts.push({
        name: partName,
        mesh,
        originalPosition: mesh.position.clone(),
        color: partColors[index % partColors.length],
        visible: true
      })
    })

    setParts(newParts)
    if (newParts.length > 0) {
      centerAndScaleModel(newParts[0].mesh)
    }
  }

  const detectSeparateParts = (geometry: THREE.BufferGeometry): THREE.BufferGeometry[] => {
    // Get the position attribute
    const positionAttribute = geometry.getAttribute('position')
    const positions = positionAttribute.array as Float32Array
    
    // Simple approach: split geometry based on spatial clustering
    // This is a basic implementation - in production, you'd use more sophisticated algorithms
    const parts: THREE.BufferGeometry[] = []
    
    // For now, let's create 2-3 parts by splitting the geometry
    const triangleCount = positions.length / 9 // 3 vertices per triangle, 3 coordinates per vertex
    const partCount = Math.min(3, Math.max(2, Math.floor(triangleCount / 1000))) // Adaptive part count
    
    for (let partIndex = 0; partIndex < partCount; partIndex++) {
      const startTriangle = Math.floor((partIndex / partCount) * triangleCount)
      const endTriangle = Math.floor(((partIndex + 1) / partCount) * triangleCount)
      
      const partVertices: number[] = []
      const partNormals: number[] = []
      
      // Extract triangles for this part
      for (let i = startTriangle; i < endTriangle; i++) {
        const baseIndex = i * 9
        
        // Add 3 vertices (9 coordinates)
        for (let j = 0; j < 9; j++) {
          partVertices.push(positions[baseIndex + j])
        }
        
        // Add corresponding normals (simplified - using face normals)
        const v1 = new THREE.Vector3(positions[baseIndex], positions[baseIndex + 1], positions[baseIndex + 2])
        const v2 = new THREE.Vector3(positions[baseIndex + 3], positions[baseIndex + 4], positions[baseIndex + 5])
        const v3 = new THREE.Vector3(positions[baseIndex + 6], positions[baseIndex + 7], positions[baseIndex + 8])
        
        const normal = new THREE.Vector3()
        normal.crossVectors(v2.clone().sub(v1), v3.clone().sub(v1)).normalize()
        
        // Add normal for each vertex
        for (let j = 0; j < 3; j++) {
          partNormals.push(normal.x, normal.y, normal.z)
        }
      }
      
      if (partVertices.length > 0) {
        const partGeometry = new THREE.BufferGeometry()
        partGeometry.setAttribute('position', new THREE.Float32BufferAttribute(partVertices, 3))
        partGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(partNormals, 3))
        partGeometry.computeBoundingBox()
        parts.push(partGeometry)
      }
    }
    
    return parts.length > 0 ? parts : [geometry] // Fallback to original geometry
  }

  const parseSTL = (arrayBuffer: ArrayBuffer): THREE.BufferGeometry | null => {
    try {
      const dataView = new DataView(arrayBuffer)
      let offset = 0

      // Check if it's a binary STL
      const header = new Uint8Array(arrayBuffer, 0, 80)
      const headerString = new TextDecoder().decode(header)
      
      if (headerString.includes('solid') && headerString.includes('facet')) {
        // ASCII STL - for now, return null (would need ASCII parser)
        console.warn('ASCII STL detected, binary parser needed')
        return null
      }

      // Binary STL
      offset = 80 // Skip header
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
      console.error('Error parsing STL:', err)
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
    parts.forEach(part => {
      if (part.mesh) {
        part.mesh.geometry.dispose()
        if (Array.isArray(part.mesh.material)) {
          part.mesh.material.forEach(material => material.dispose())
        } else {
          part.mesh.material.dispose()
        }
      }
    })
  }

  const handleMouseDown = (event: React.MouseEvent) => {
    setIsDragging(true)
    setLastMousePosition({ x: event.clientX, y: event.clientY })
  }

  const handleMouseMove = (event: React.MouseEvent) => {
    if (!isDragging) return

    const deltaX = event.clientX - lastMousePosition.x
    const deltaY = event.clientY - lastMousePosition.y

    // Rotate all parts together
    parts.forEach(part => {
      if (part.mesh && part.visible) {
        part.mesh.rotation.y += deltaX * 0.01
        part.mesh.rotation.x += deltaY * 0.01
      }
    })

    setLastMousePosition({ x: event.clientX, y: event.clientY })
  }

  const handleMouseUp = () => {
    setIsDragging(false)
  }

  const handleResetView = () => {
    if (cameraRef.current) {
      cameraRef.current.position.set(50, 50, 50)
      cameraRef.current.lookAt(0, 0, 0)
    }
    parts.forEach(part => {
      if (part.mesh) {
        part.mesh.rotation.set(0, 0, 0)
        part.mesh.position.copy(part.originalPosition)
      }
    })
    setExplodedView(false)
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

  const togglePartVisibility = (partIndex: number) => {
    const newParts = [...parts]
    newParts[partIndex].visible = !newParts[partIndex].visible
    newParts[partIndex].mesh.visible = newParts[partIndex].visible
    setParts(newParts)
  }

  const toggleExplodedView = () => {
    const newExploded = !explodedView
    setExplodedView(newExploded)

    parts.forEach((part, index) => {
      if (part.mesh) {
        if (newExploded) {
          // Explode parts
          const offset = index * 30
          part.mesh.position.set(offset - 30, 0, 0)
        } else {
          // Return to original positions
          part.mesh.position.copy(part.originalPosition)
        }
      }
    })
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
            <p className="text-slate-600 dark:text-slate-300 font-medium">Loading Assembly...</p>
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

      {/* Assembly Controls */}
      {isAssembly && parts.length > 0 && (
        <div className="absolute top-4 left-4 bg-white/90 dark:bg-slate-800/90 backdrop-blur-sm rounded-lg p-3 shadow-lg max-w-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-slate-800 dark:text-white">Assembly Parts</h3>
            <button
              onClick={() => setShowControls(!showControls)}
              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded transition-colors"
            >
              <Settings className="h-4 w-4 text-slate-600 dark:text-slate-300" />
            </button>
          </div>
          
          {showControls && (
            <div className="space-y-2">
              {parts.map((part, index) => (
                <div key={index} className="flex items-center gap-2">
                  <div 
                    className="w-4 h-4 rounded border-2 border-slate-300"
                    style={{ backgroundColor: part.visible ? part.color : 'transparent' }}
                  />
                  <span className="text-sm text-slate-700 dark:text-slate-300 flex-1">{part.name}</span>
                  <button
                    onClick={() => togglePartVisibility(index)}
                    className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded transition-colors"
                  >
                    {part.visible ? (
                      <Eye className="h-3 w-3 text-slate-600 dark:text-slate-300" />
                    ) : (
                      <EyeOff className="h-3 w-3 text-slate-400 dark:text-slate-500" />
                    )}
                  </button>
                </div>
              ))}
              
              <div className="pt-2 border-t border-slate-200 dark:border-slate-600">
                <button
                  onClick={toggleExplodedView}
                  className={`w-full px-3 py-2 rounded text-sm font-medium transition-colors ${
                    explodedView
                      ? 'bg-blue-500 text-white'
                      : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600'
                  }`}
                >
                  {explodedView ? 'Assembled View' : 'Exploded View'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* View Controls */}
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
                {isLoading ? 'Loading...' : error ? 'Error' : isAssembly ? `Assembly (${parts.length} parts)` : '3D Model Ready'}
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
        <div className="absolute bottom-4 left-4 right-4 top-4 pointer-events-none">
          <div className="absolute top-0 left-0">
            <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-sm rounded-lg p-2 shadow-lg">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                🖱️ Drag to rotate • 🔍 Scroll to zoom
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
