"use client"

import React, { useRef, useEffect, useState } from 'react'
import { Eye, Download, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react'

interface ModelViewerProps {
  fileUrl: string
  filename: string
  onDownload: () => void
}

export default function ModelViewer({ fileUrl, filename, onDownload }: ModelViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!fileUrl) return

    const loadModel = async () => {
      try {
        setIsLoading(true)
        setError(null)

        // For now, show a placeholder since we need to implement STL/STEP loading
        // In a full implementation, you would use Three.js with STLLoader
        console.log(`Loading model: ${fileUrl}`)
        
        // Simulate loading time
        await new Promise(resolve => setTimeout(resolve, 2000))
        
        setIsLoading(false)
      } catch (err) {
        setError('Failed to load 3D model')
        setIsLoading(false)
      }
    }

    loadModel()
  }, [fileUrl])

  const handleResetView = () => {
    // Reset camera position
    console.log('Resetting view')
  }

  const handleZoomIn = () => {
    // Zoom in
    console.log('Zooming in')
  }

  const handleZoomOut = () => {
    // Zoom out
    console.log('Zooming out')
  }

  return (
    <div className="relative w-full h-96 bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 rounded-2xl border-2 border-slate-200 dark:border-slate-700 overflow-hidden">
      {/* 3D Viewer Canvas */}
      <canvas
        ref={canvasRef}
        className="w-full h-full"
        style={{ background: 'linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)' }}
      />

      {/* Loading Overlay */}
      {isLoading && (
        <div className="absolute inset-0 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm flex items-center justify-center">
          <div className="text-center space-y-4">
            <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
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
              <p className="text-sm text-slate-600 dark:text-slate-300">3D Model Ready</p>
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

      {/* Placeholder 3D Model (for demonstration) */}
      {!isLoading && !error && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-center space-y-4">
            <div className="w-32 h-32 bg-gradient-to-br from-blue-400 to-purple-500 rounded-2xl shadow-2xl flex items-center justify-center mx-auto transform rotate-12 hover:rotate-0 transition-transform duration-500">
              <Eye className="h-16 w-16 text-white" />
            </div>
            <div className="space-y-2">
              <p className="text-lg font-semibold text-slate-700 dark:text-slate-200">3D Model Viewer</p>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {filename} loaded successfully
              </p>
              <p className="text-xs text-slate-400 dark:text-slate-500">
                Three.js integration coming soon
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
