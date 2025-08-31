"use client"

import React, { useState, useEffect, useRef } from 'react'
import { Plus, Package, Search, Filter, Eye, Download, Trash2, Loader2, X } from 'lucide-react'
import axios from 'axios'
import STLViewer from './STLViewer'

interface Part {
  id: string
  name: string
  description: string
  category: string
  file_url: string
  filename: string
  cadquery_code: string
  metadata: any
  created_at: string
}

export default function PartsLibrary() {
  const [parts, setParts] = useState<Part[]>([])
  const [filteredParts, setFilteredParts] = useState<Part[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [selectedPart, setSelectedPart] = useState<Part | null>(null)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [loading, setLoading] = useState(true)
  
  // Generation states (copied from ModelGenerator)
  const [isGenerating, setIsGenerating] = useState(false)
  const [status, setStatus] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)
  const [loadingStep, setLoadingStep] = useState(0)
  const [lastGenerationId, setLastGenerationId] = useState<string | null>(null)
  const eventSourceRef = useRef<EventSource | null>(null)
  
  // Form states
  const [newPart, setNewPart] = useState({ name: '', description: '', category: 'general' })

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

  // Load parts from localStorage on component mount
  useEffect(() => {
    const savedParts = localStorage.getItem('cadcraft_parts')
    if (savedParts) {
      try {
        const parsedParts = JSON.parse(savedParts)
        setParts(parsedParts)
        setFilteredParts(parsedParts)
        setLoading(false)
      } catch (error) {
        console.error('Error loading parts from localStorage:', error)
        setLoading(false)
      }
    } else {
      setLoading(false)
    }
  }, [])

  // Save parts to localStorage whenever parts change
  useEffect(() => {
    if (parts.length > 0) {
      localStorage.setItem('cadcraft_parts', JSON.stringify(parts))
    }
  }, [parts])

  // Filter parts based on search and category
  useEffect(() => {
    let filtered = parts

    if (searchTerm) {
      filtered = filtered.filter(part =>
        part.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        part.description.toLowerCase().includes(searchTerm.toLowerCase())
      )
    }

    if (selectedCategory !== 'all') {
      filtered = filtered.filter(part => part.category === selectedCategory)
    }

    setFilteredParts(filtered)
  }, [parts, searchTerm, selectedCategory])

  // EXACT same generation flow as ModelGenerator
  const handleCreatePart = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newPart.name.trim() || !newPart.description.trim()) return

    setIsGenerating(true)
    setError(null)
    setStatus(null)
    setLoadingStep(0)

    try {
      // Step 1: Generating CADQuery code (SAME as ModelGenerator)
      setLoadingStep(1)
      
      const response = await axios.post(`${API_URL}/api/create-model`, {
        description: `Create a ${newPart.name}: ${newPart.description}. This should be a single part, not an assembly.`,
        file_format: 'stl',
        assembly_mode: false
      })
      
      // Store the generation ID
      setLastGenerationId(response.data.generation_id)
      const { generation_id } = response.data
      
      // Start listening for status updates (SAME as ModelGenerator)
      startStatusUpdates(generation_id)
      
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to generate model')
      setIsGenerating(false)
    }
  }

  // EXACT same status update flow as ModelGenerator
  const startStatusUpdates = (generationId: string) => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close()
    }

    const eventSource = new EventSource(`${API_URL}/api/stream/${generationId}`)
    eventSourceRef.current = eventSource

    eventSource.onmessage = (event) => {
      try {
        const statusData = JSON.parse(event.data)
        console.log('Status update received:', statusData)
        setStatus(statusData)

        if (statusData.status === 'completed' || statusData.status === 'error') {
          console.log('Generation completed with status:', statusData.status)
          if (statusData.status === 'completed' && statusData.file_url) {
            console.log('Creating part with data:', statusData)
            // Create part object with completed data
            const part: Part = {
              id: `part_${generationId}`,
              name: newPart.name,
              description: newPart.description,
              category: newPart.category,
              file_url: statusData.file_url,
              filename: statusData.filename || 'model.stl',
              cadquery_code: statusData.cadquery_code || '',
              metadata: {
                dimensions: {},
                created_by: 'ai'
              },
              created_at: new Date().toISOString()
            }
            
            console.log('Adding part to list:', part)
            // Add to parts list
            setParts(prev => {
              console.log('Previous parts:', prev)
              const newParts = [part, ...prev]
              console.log('New parts list:', newParts)
              return newParts
            })
            
            // Reset form and close modal
            setNewPart({ name: '', description: '', category: 'general' })
            setShowCreateModal(false)
            console.log('Modal closed, form reset')
          }
          
          setIsGenerating(false)
          eventSource.close()
        }
      } catch (error) {
        console.error('Error parsing status update:', error)
      }
    }

    eventSource.onerror = () => {
      setError('Connection error')
      setIsGenerating(false)
      eventSource.close()
    }
  }

  const handleDownload = (part: Part) => {
    // SAME as ModelGenerator
    if (part.file_url) {
      window.open(`${API_URL}${part.file_url}`, '_blank')
    }
  }

  const categories = ['all', ...Array.from(new Set(parts.map(p => p.category)))]

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-lg">Loading parts library...</div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold">Parts Library</h1>
          <p className="text-gray-600">Create and manage individual parts</p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
        >
          <Plus size={20} />
          Create Part
        </button>
      </div>

      {/* Search and Filter */}
      <div className="flex gap-4">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
          <input
            type="text"
            placeholder="Search parts..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="px-4 py-2 border rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        >
          <option value="all">All Categories</option>
          {categories.slice(1).map(category => (
            <option key={category} value={category}>{category}</option>
          ))}
        </select>
      </div>

      {/* Parts List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredParts.map((part) => (
          <div
            key={part.id}
            onClick={() => setSelectedPart(part)}
            className="p-4 border rounded-lg hover:shadow-md cursor-pointer transition-shadow"
          >
            <div className="flex items-center gap-3 mb-2">
              <Package className="text-blue-500" size={20} />
              <h3 className="font-medium">{part.name}</h3>
            </div>
            <p className="text-sm text-gray-600 mb-2">{part.description}</p>
            <div className="flex justify-between items-center text-xs text-gray-500">
              <span className="bg-gray-100 px-2 py-1 rounded">{part.category}</span>
              <span>{new Date(part.created_at).toLocaleDateString()}</span>
            </div>
          </div>
        ))}
      </div>

      {filteredParts.length === 0 && (
        <div className="text-center py-12">
          <Package className="mx-auto text-gray-400 mb-4" size={48} />
          <h3 className="text-lg font-medium text-gray-900 mb-2">No parts found</h3>
          <p className="text-gray-600">Create your first part to get started</p>
        </div>
      )}

      {/* Create Part Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h2 className="text-xl font-bold mb-4">Create New Part</h2>
            <form onSubmit={handleCreatePart}>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Name</label>
                  <input
                    type="text"
                    value={newPart.name}
                    onChange={(e) => setNewPart({...newPart, name: e.target.value})}
                    className="w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="e.g., Door Hinge"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Description</label>
                  <textarea
                    value={newPart.description}
                    onChange={(e) => setNewPart({...newPart, description: e.target.value})}
                    className="w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Describe the part you want to create..."
                    rows={3}
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Category</label>
                  <select
                    value={newPart.category}
                    onChange={(e) => setNewPart({...newPart, category: e.target.value})}
                    className="w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="general">General</option>
                    <option value="hardware">Hardware</option>
                    <option value="mechanical">Mechanical</option>
                    <option value="structural">Structural</option>
                    <option value="electrical">Electrical</option>
                  </select>
                </div>
              </div>
              
              <div className="flex gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 px-4 py-2 border rounded-md hover:bg-gray-50"
                  disabled={isGenerating}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isGenerating}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
                >
                  {isGenerating ? 'Creating...' : 'Create Part'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Generation Status Modal (SAME as ModelGenerator) */}
      {isGenerating && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h2 className="text-xl font-bold mb-4">Creating Part</h2>
            
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className={`w-3 h-3 rounded-full ${loadingStep >= 1 ? 'bg-blue-500' : 'bg-gray-300'}`} />
                <span className={loadingStep >= 1 ? 'text-blue-600' : 'text-gray-500'}>
                  Generating CADQuery code...
                </span>
                {loadingStep >= 1 && <Loader2 className="w-4 h-4 animate-spin text-blue-500" />}
              </div>
              
              <div className="flex items-center gap-3">
                <div className={`w-3 h-3 rounded-full ${loadingStep >= 2 ? 'bg-blue-500' : 'bg-gray-300'}`} />
                <span className={loadingStep >= 2 ? 'text-blue-600' : 'text-gray-500'}>
                  Executing CADQuery code...
                </span>
                {loadingStep >= 2 && <Loader2 className="w-4 h-4 animate-spin text-blue-500" />}
              </div>
              
              <div className="flex items-center gap-3">
                <div className={`w-3 h-3 rounded-full ${loadingStep >= 3 ? 'bg-blue-500' : 'bg-gray-300'}`} />
                <span className={loadingStep >= 3 ? 'text-blue-600' : 'text-gray-500'}>
                  Generating 3D model...
                </span>
                {loadingStep >= 3 && <Loader2 className="w-4 h-4 animate-spin text-blue-500" />}
              </div>
            </div>

            {error && (
              <div className="mt-4 p-3 bg-red-100 border border-red-300 rounded-md">
                <p className="text-red-700 text-sm">{error}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Part Preview Modal */}
      {selectedPart && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg w-full max-w-4xl max-h-[90vh] overflow-auto">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">{selectedPart.name}</h2>
                <button
                  onClick={() => setSelectedPart(null)}
                  className="text-gray-500 hover:text-gray-700"
                >
                  <X size={24} />
                </button>
              </div>
              
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div>
                  <h3 className="font-medium mb-2">3D Preview</h3>
                  <div className="border rounded-lg h-64">
                    <STLViewer 
                      fileUrl={selectedPart.file_url}
                      filename={selectedPart.filename}
                      onDownload={() => handleDownload(selectedPart)}
                    />
                  </div>
                </div>
                
                <div>
                  <h3 className="font-medium mb-2">Part Details</h3>
                  <div className="space-y-2 text-sm">
                    <div><strong>ID:</strong> {selectedPart.id}</div>
                    <div><strong>Category:</strong> {selectedPart.category}</div>
                    <div><strong>Created:</strong> {new Date(selectedPart.created_at).toLocaleString()}</div>
                    {selectedPart.metadata && Object.keys(selectedPart.metadata).length > 0 && (
                      <div>
                        <strong>Metadata:</strong>
                        <pre className="mt-1 p-2 bg-gray-100 rounded text-xs overflow-auto">
                          {JSON.stringify(selectedPart.metadata, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                  
                  <div className="mt-4">
                    <button
                      onClick={() => handleDownload(selectedPart)}
                      className="w-full px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                    >
                      Download STL
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}