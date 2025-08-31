"use client"

import React, { useState, useRef } from 'react'
import { Download, Loader2, Play, AlertCircle, CheckCircle, Sparkles, Zap, Cpu, Wand2, X, Layers } from 'lucide-react'
import axios from 'axios'
import STLViewer from './STLViewer'
import AssemblyViewer from './AssemblyViewer'

interface GenerationStatus {
  status: string
  message: string
  progress: number
  file_url?: string
  filename?: string
  assembly_instructions?: string
  cadquery_code?: string
}

interface Example {
  title: string
  description: string
  category: string
}

export default function ModelGenerator() {
  const [description, setDescription] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [status, setStatus] = useState<GenerationStatus | null>(null)
  const [examples, setExamples] = useState<Example[]>([])
  const [error, setError] = useState<string | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [loadingStep, setLoadingStep] = useState(0)
  const [isAssemblyMode, setIsAssemblyMode] = useState(false)
  const [lastGenerationId, setLastGenerationId] = useState<string | null>(null)
  const [generatedModel, setGeneratedModel] = useState<{
    fileUrl: string;
    filename: string;
    cadqueryCode: string;
  } | null>(null)
  const eventSourceRef = useRef<EventSource | null>(null)

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

  React.useEffect(() => {
    // Load examples on component mount
    loadExamples()
  }, [])

  const loadExamples = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/examples`)
      setExamples(response.data.examples)
    } catch (err) {
      console.error('Failed to load examples:', err)
    }
  }

  const handleGenerate = async () => {
    if (!description.trim()) {
      setError('Please enter a description for your 3D model')
      return
    }

    setIsGenerating(true)
    setError(null)
    setStatus(null)
    setShowModal(true)
    setLoadingStep(0)

    try {
      // Step 1: Generating CADQuery code
      setLoadingStep(1)
      
      const response = await axios.post(`${API_URL}/api/create-model`, {
        description: description.trim(),
        file_format: 'step',
        assembly_mode: isAssemblyMode
      })
      
      // Store the generation ID to prevent cache issues
      setLastGenerationId(response.data.generation_id)

      const { generation_id } = response.data
      
      // Start listening for status updates
      startStatusUpdates(generation_id)
      
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to generate model')
      setIsGenerating(false)
      setShowModal(false)
    }
  }

  const startStatusUpdates = (generationId: string) => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close()
    }

    const eventSource = new EventSource(`${API_URL}/api/stream/${generationId}`)
    eventSourceRef.current = eventSource

    eventSource.onmessage = (event) => {
      try {
        const statusData: GenerationStatus = JSON.parse(event.data)
        setStatus(statusData)

        // Update loading steps based on status
        if (statusData.status === 'generating_code') {
          setLoadingStep(1) // Generating CADQuery code
        } else if (statusData.status === 'executing_cadquery') {
          setLoadingStep(2) // Spinning up Docker container
        } else if (statusData.status === 'rendering_model') {
          setLoadingStep(3) // Rendering 3D model in Three.js
        } else if (statusData.status === 'completed') {
          setLoadingStep(4) // All steps completed
        }

        if (statusData.status === 'completed' || statusData.status === 'error') {
          if (statusData.status === 'completed' && statusData.file_url) {
            // Add cache-busting parameter to ensure fresh model
            const cacheBuster = `?t=${Date.now()}&id=${lastGenerationId}`
            setGeneratedModel({
              fileUrl: `${statusData.file_url}${cacheBuster}`,
              filename: statusData.filename || 'model.stl',
              cadqueryCode: statusData.cadquery_code || ''
            })
          }
          setIsGenerating(false)
          setShowModal(false)
          eventSource.close()
        }
      } catch (err) {
        console.error('Error parsing status update:', err)
      }
    }

    eventSource.onerror = () => {
      setError('Connection lost. Please try again.')
      setIsGenerating(false)
      eventSource.close()
    }
  }

  const handleExampleClick = (example: Example) => {
    setDescription(example.description)
    setError(null)
  }

  const handleDownload = () => {
    if (status?.file_url) {
      // Open file in new tab
      window.open(`${API_URL}${status.file_url}`, '_blank')
    }
  }

  React.useEffect(() => {
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close()
      }
    }
  }, [])

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900">
      {/* Floating background elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-64 h-64 bg-blue-400/20 rounded-full blur-3xl animate-float"></div>
        <div className="absolute top-3/4 right-1/4 w-96 h-96 bg-purple-400/20 rounded-full blur-3xl animate-float" style={{animationDelay: '1s'}}></div>
        <div className="absolute bottom-1/4 left-1/3 w-80 h-80 bg-cyan-400/20 rounded-full blur-3xl animate-float" style={{animationDelay: '2s'}}></div>
      </div>

      <div className="relative max-w-6xl mx-auto p-6 space-y-12">
        {/* Hero Header */}
        <div className="text-center space-y-6 pt-12">
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-500/10 to-purple-500/10 rounded-full border border-blue-200/50 dark:border-blue-800/50 backdrop-blur-sm">
            <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span className="text-sm font-medium text-blue-700 dark:text-blue-300">AI-Powered 3D Generation</span>
          </div>
          
          <h1 className="text-6xl md:text-7xl font-bold bg-gradient-to-r from-slate-900 via-blue-800 to-purple-800 dark:from-white dark:via-blue-200 dark:to-purple-200 bg-clip-text text-transparent animate-gradient leading-tight">
            CadCraft
          </h1>
          
          <p className="text-xl md:text-2xl text-slate-600 dark:text-slate-300 max-w-3xl mx-auto leading-relaxed">
            Transform your ideas into precise 3D models with the power of AI and CADQuery
          </p>
          
          {/* Assembly Mode Toggle */}
          <div className="flex justify-center mt-8">
            <div className="bg-white/50 dark:bg-slate-800/50 backdrop-blur-sm border-2 border-slate-200/50 dark:border-slate-700/50 rounded-2xl p-1">
              <div className="flex gap-1">
                <button
                  onClick={() => setIsAssemblyMode(false)}
                  className={`px-6 py-3 rounded-xl font-semibold transition-all duration-300 ${
                    !isAssemblyMode
                      ? 'bg-blue-500 text-white shadow-lg'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/50 dark:hover:bg-slate-700/50'
                  }`}
                >
                  Single Part
                </button>
                <button
                  onClick={() => setIsAssemblyMode(true)}
                  className={`px-6 py-3 rounded-xl font-semibold transition-all duration-300 ${
                    isAssemblyMode
                      ? 'bg-green-500 text-white shadow-lg'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/50 dark:hover:bg-slate-700/50'
                  }`}
                >
                  Assembly Mode
                </button>
              </div>
            </div>
          </div>
          
          {isAssemblyMode && (
            <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl p-4 max-w-2xl mx-auto mt-6">
              <p className="text-green-700 dark:text-green-300 font-medium">
                🧩 Assembly Mode: Create multiple parts that fit together perfectly!
              </p>
              <p className="text-sm text-green-600 dark:text-green-400 mt-1">
                Try: "Create a bolt and nut assembly" or "Create a hammer with handle and head"
              </p>
            </div>
          )}

          <div className="flex items-center justify-center gap-6 text-sm text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-yellow-500" />
              <span>Lightning Fast</span>
            </div>
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-green-500" />
              <span>AI-Powered</span>
            </div>
            <div className="flex items-center gap-2">
              <Wand2 className="h-4 w-4 text-purple-500" />
              <span>Precision Engineering</span>
            </div>
          </div>
        </div>

        {/* Main Input Card */}
        <div className="relative">
          <div className="absolute inset-0 bg-gradient-to-r from-blue-600 to-purple-600 rounded-3xl blur-xl opacity-20 animate-glow"></div>
          <div className="relative glass rounded-3xl p-8 md:p-12 space-y-8 border border-white/20 shadow-2xl">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl text-white shadow-lg">
                  <Wand2 className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-slate-800 dark:text-white">Describe Your Vision</h2>
                  <p className="text-slate-600 dark:text-slate-300">Tell us what you want to create, and we'll make it real</p>
                </div>
              </div>
              
              <div className="relative">
                <textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="✨ Imagine and describe your 3D model...

Examples:
• A mechanical gear with 24 teeth, 60mm diameter, and 8mm thickness
• A smartphone case with rounded corners and camera cutout
• A decorative vase with spiral patterns, 200mm tall
• An ergonomic door handle with modern curves"
                  className="w-full min-h-[200px] p-6 bg-white/50 dark:bg-slate-800/50 backdrop-blur-sm border-2 border-slate-200/50 dark:border-slate-700/50 rounded-2xl resize-none focus:outline-none focus:border-blue-400 dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-100 dark:focus:ring-blue-900/30 transition-all duration-300 text-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 leading-relaxed"
                  disabled={isGenerating}
                />
                <div className="absolute bottom-4 right-4 text-xs text-slate-400 dark:text-slate-500">
                  {description.length}/1000
                </div>
              </div>
            </div>

            <button
              onClick={handleGenerate}
              disabled={isGenerating || !description.trim()}
              className="group relative w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white py-6 px-8 rounded-2xl font-semibold text-lg shadow-xl hover:shadow-2xl disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300 transform hover:scale-[1.02] active:scale-[0.98] overflow-hidden"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000"></div>
              <div className="relative flex items-center justify-center gap-3">
                {isGenerating ? (
                  <>
                    <Loader2 className="h-6 w-6 animate-spin" />
                    <span>Creating Your Model...</span>
                    <div className="flex gap-1 ml-2">
                      <div className="w-2 h-2 bg-white/60 rounded-full animate-bounce"></div>
                      <div className="w-2 h-2 bg-white/60 rounded-full animate-bounce" style={{animationDelay: '0.1s'}}></div>
                      <div className="w-2 h-2 bg-white/60 rounded-full animate-bounce" style={{animationDelay: '0.2s'}}></div>
                    </div>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-6 w-6" />
                    <span>Generate 3D Model</span>
                    <div className="ml-2 text-sm opacity-75">Press Enter ↵</div>
                  </>
                )}
              </div>
            </button>

            {error && (
              <div className="flex items-center gap-3 p-4 bg-red-50 dark:bg-red-900/20 border-2 border-red-200 dark:border-red-800 rounded-2xl text-red-700 dark:text-red-400 animate-in slide-in-from-top-2 duration-300">
                <div className="p-2 bg-red-100 dark:bg-red-900/40 rounded-xl">
                  <AlertCircle className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-medium">Oops! Something went wrong</p>
                  <p className="text-sm opacity-90">{error}</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Status Updates */}
        {status && (
          <div className="relative">
            <div className="absolute inset-0 bg-gradient-to-r from-green-400 to-blue-500 rounded-3xl blur-xl opacity-20"></div>
            <div className="relative glass rounded-3xl p-8 space-y-6 border border-white/20 shadow-xl">
              <div className="flex items-center gap-4">
                <div className={`p-3 rounded-2xl shadow-lg ${
                  status.status === 'completed' 
                    ? 'bg-gradient-to-br from-green-500 to-emerald-600 text-white' 
                    : status.status === 'error' 
                    ? 'bg-gradient-to-br from-red-500 to-rose-600 text-white'
                    : 'bg-gradient-to-br from-blue-500 to-indigo-600 text-white animate-pulse'
                }`}>
                  {status.status === 'completed' ? (
                    <CheckCircle className="h-6 w-6" />
                  ) : status.status === 'error' ? (
                    <AlertCircle className="h-6 w-6" />
                  ) : (
                    <Loader2 className="h-6 w-6 animate-spin" />
                  )}
                </div>
                <div>
                  <h3 className="text-xl font-bold text-slate-800 dark:text-white">
                    {status.status === 'completed' ? '🎉 Success!' : status.status === 'error' ? '❌ Error' : '⚡ Processing...'}
                  </h3>
                  <p className="text-slate-600 dark:text-slate-300">{status.message}</p>
                </div>
              </div>

              {status.status !== 'error' && (
                <div className="space-y-2">
                  <div className="flex justify-between text-sm text-slate-600 dark:text-slate-400">
                    <span>Progress</span>
                    <span>{status.progress}%</span>
                  </div>
                  <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-3 overflow-hidden">
                    <div
                      className="bg-gradient-to-r from-blue-500 to-purple-600 h-3 rounded-full transition-all duration-500 ease-out relative overflow-hidden"
                      style={{ width: `${status.progress}%` }}
                    >
                      <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/30 to-white/0 animate-pulse"></div>
                    </div>
                  </div>
                </div>
              )}

              {status.status === 'completed' && status.file_url && (
                <div className="space-y-4">
                  {/* 3D Model Viewer */}
                  {isAssemblyMode ? (
                    <AssemblyViewer
                      fileUrl={status.file_url}
                      filename={status.filename || 'assembly.step'}
                      onDownload={handleDownload}
                      isAssembly={true}
                    />
                  ) : (
                    <STLViewer
                      fileUrl={status.file_url}
                      filename={status.filename || 'model.step'}
                      onDownload={handleDownload}
                    />
                  )}
                  
                  {/* Assembly Instructions */}
                  {isAssemblyMode && status.assembly_instructions && (
                    <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl p-4">
                      <h3 className="font-semibold text-blue-800 dark:text-blue-200 mb-3 flex items-center gap-2">
                        <Layers className="h-5 w-5" />
                        Assembly Instructions
                      </h3>
                      <div className="text-sm text-blue-700 dark:text-blue-300 space-y-2">
                        {status.assembly_instructions.split('\n').map((instruction, index) => (
                          instruction.trim() && (
                            <div key={index} className="flex items-start gap-2">
                              <span className="text-blue-500 font-medium">{index + 1}.</span>
                              <span>{instruction.replace(/^#\s*/, '').trim()}</span>
                            </div>
                          )
                        ))}
                      </div>
                    </div>
                  )}
                  
                  {/* Download Button */}
                  <button
                    onClick={handleDownload}
                    className="group w-full bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white py-4 px-6 rounded-2xl font-semibold text-lg shadow-lg hover:shadow-xl transition-all duration-300 transform hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-3"
                  >
                    <Download className="h-5 w-5 group-hover:animate-bounce" />
                    <span>Download {status.filename}</span>
                    <div className="text-sm opacity-75">Ready! 🚀</div>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Examples Section */}
        {examples.length > 0 && (
          <div className="space-y-8">
            <div className="text-center space-y-2">
              <h2 className="text-3xl font-bold text-slate-800 dark:text-white">✨ Get Inspired</h2>
              <p className="text-slate-600 dark:text-slate-300">Click any example to get started instantly</p>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {examples.map((example, index) => (
                <div
                  key={index}
                  onClick={() => handleExampleClick(example)}
                  className="group relative glass rounded-2xl p-6 cursor-pointer transition-all duration-300 hover:scale-[1.02] hover:shadow-xl border border-white/20 backdrop-blur-sm"
                >
                  <div className="absolute inset-0 bg-gradient-to-br from-blue-500/10 to-purple-500/10 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
                  
                  <div className="relative space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-lg text-slate-800 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                        {example.title}
                      </h3>
                      <div className="p-2 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg text-white shadow-lg group-hover:shadow-xl transition-shadow">
                        <Sparkles className="h-4 w-4" />
                      </div>
                    </div>
                    
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors">
                      {example.description}
                    </p>
                    
                    <div className="flex items-center justify-between">
                      <span className="inline-block px-3 py-1 text-xs font-medium bg-gradient-to-r from-blue-100 to-purple-100 dark:from-blue-900/30 dark:to-purple-900/30 text-blue-700 dark:text-blue-300 rounded-full border border-blue-200/50 dark:border-blue-800/50">
                        {example.category}
                      </span>
                      <div className="text-xs text-slate-400 dark:text-slate-500 group-hover:text-blue-500 transition-colors">
                        Click to use →
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Loading Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-8 max-w-md w-full mx-4 shadow-2xl">
            <div className="text-center space-y-6">
              {/* Header */}
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-semibold text-slate-800 dark:text-white">
                  Creating Your 3D Model
                </h3>
                <button
                  onClick={() => {
                    setShowModal(false)
                    setIsGenerating(false)
                    if (eventSourceRef.current) {
                      eventSourceRef.current.close()
                    }
                  }}
                  className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
                >
                  <X className="h-5 w-5 text-slate-500" />
                </button>
              </div>

              {/* Progress Steps */}
              <div className="space-y-4">
                {/* Step 1: Generating CADQuery Code */}
                <div className={`flex items-center gap-3 p-3 rounded-lg transition-all duration-300 ${
                  loadingStep >= 1 
                    ? 'bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800' 
                    : 'bg-slate-50 dark:bg-slate-700'
                }`}>
                  <div className={`p-2 rounded-lg ${
                    loadingStep >= 1 
                      ? 'bg-blue-500 text-white' 
                      : 'bg-slate-200 dark:bg-slate-600 text-slate-500'
                  }`}>
                    {loadingStep > 1 ? (
                      <CheckCircle className="h-5 w-5" />
                    ) : loadingStep === 1 ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Cpu className="h-5 w-5" />
                    )}
                  </div>
                  <div className="flex-1 text-left">
                    <p className={`font-medium ${
                      loadingStep >= 1 
                        ? 'text-blue-700 dark:text-blue-300' 
                        : 'text-slate-600 dark:text-slate-400'
                    }`}>
                      Generating CADQuery Code
                    </p>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      AI is creating custom 3D model code
                    </p>
                  </div>
                </div>

                {/* Step 2: Docker Container */}
                <div className={`flex items-center gap-3 p-3 rounded-lg transition-all duration-300 ${
                  loadingStep >= 2 
                    ? 'bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800' 
                    : 'bg-slate-50 dark:bg-slate-700'
                }`}>
                  <div className={`p-2 rounded-lg ${
                    loadingStep >= 2 
                      ? 'bg-green-500 text-white' 
                      : 'bg-slate-200 dark:bg-slate-600 text-slate-500'
                  }`}>
                    {loadingStep > 2 ? (
                      <CheckCircle className="h-5 w-5" />
                    ) : loadingStep === 2 ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Zap className="h-5 w-5" />
                    )}
                  </div>
                  <div className="flex-1 text-left">
                    <p className={`font-medium ${
                      loadingStep >= 2 
                        ? 'text-green-700 dark:text-green-300' 
                        : 'text-slate-600 dark:text-slate-400'
                    }`}>
                      Spinning up Docker Container
                    </p>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Executing CADQuery code in secure environment
                    </p>
                  </div>
                </div>

                {/* Step 3: Rendering 3D Model */}
                <div className={`flex items-center gap-3 p-3 rounded-lg transition-all duration-300 ${
                  loadingStep >= 3 
                    ? 'bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800' 
                    : 'bg-slate-50 dark:bg-slate-700'
                }`}>
                  <div className={`p-2 rounded-lg ${
                    loadingStep >= 3 
                      ? 'bg-purple-500 text-white' 
                      : 'bg-slate-200 dark:bg-slate-600 text-slate-500'
                  }`}>
                    {loadingStep > 3 ? (
                      <CheckCircle className="h-5 w-5" />
                    ) : loadingStep === 3 ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Wand2 className="h-5 w-5" />
                    )}
                  </div>
                  <div className="flex-1 text-left">
                    <p className={`font-medium ${
                      loadingStep >= 3 
                        ? 'text-purple-700 dark:text-purple-300' 
                        : 'text-slate-600 dark:text-slate-400'
                    }`}>
                      Rendering 3D Model in Three.js
                    </p>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Preparing interactive 3D visualization
                    </p>
                  </div>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-2">
                <div 
                  className="bg-gradient-to-r from-blue-500 to-purple-500 h-2 rounded-full transition-all duration-500"
                  style={{ width: `${(loadingStep / 3) * 100}%` }}
                />
              </div>

              {/* Status Message */}
              {status?.message && (
                <p className="text-sm text-slate-600 dark:text-slate-400 italic">
                  {status.message}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
