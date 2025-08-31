"use client"

import React, { useState, useEffect } from 'react'
import { Plus, Package, Search, Eye, Download, Trash2, Move, RotateCcw, Settings } from 'lucide-react'
import axios from 'axios'
import AssemblyViewer from './AssemblyViewer'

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

interface AssemblyPart {
  part_id: string
  position: [number, number, number]
  rotation: [number, number, number]
  scale: number
}

interface Assembly {
  id: string
  name: string
  description: string
  parts: AssemblyPart[]
  file_url: string
  filename: string
  cadquery_code: string
  created_at: string
}

interface CreateAssemblyModalProps {
  isOpen: boolean
  onClose: () => void
  onAssemblyCreated: (assembly: Assembly) => void
  availableParts: Part[]
}

const CreateAssemblyModal: React.FC<CreateAssemblyModalProps> = ({ 
  isOpen, 
  onClose, 
  onAssemblyCreated, 
  availableParts 
}) => {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [selectedParts, setSelectedParts] = useState<AssemblyPart[]>([])
  const [isCreating, setIsCreating] = useState(false)

  const addPart = (part: Part) => {
    const newAssemblyPart: AssemblyPart = {
      part_id: part.id,
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: 1.0
    }
    setSelectedParts(prev => [...prev, newAssemblyPart])
  }

  const removePart = (index: number) => {
    setSelectedParts(prev => prev.filter((_, i) => i !== index))
  }

  const updatePartPosition = (index: number, axis: 'x' | 'y' | 'z', value: number) => {
    setSelectedParts(prev => prev.map((part, i) => {
      if (i === index) {
        const newPosition = [...part.position] as [number, number, number]
        if (axis === 'x') newPosition[0] = value
        if (axis === 'y') newPosition[1] = value
        if (axis === 'z') newPosition[2] = value
        return { ...part, position: newPosition }
      }
      return part
    }))
  }

  const updatePartRotation = (index: number, axis: 'x' | 'y' | 'z', value: number) => {
    setSelectedParts(prev => prev.map((part, i) => {
      if (i === index) {
        const newRotation = [...part.rotation] as [number, number, number]
        if (axis === 'x') newRotation[0] = value
        if (axis === 'y') newRotation[1] = value
        if (axis === 'z') newRotation[2] = value
        return { ...part, rotation: newRotation }
      }
      return part
    }))
  }

  const updatePartScale = (index: number, value: number) => {
    setSelectedParts(prev => prev.map((part, i) => {
      if (i === index) {
        return { ...part, scale: value }
      }
      return part
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !description.trim() || selectedParts.length === 0) return

    setIsCreating(true)
    try {
      // Create assembly description with size adjustment instructions (keep under 1000 chars)
      const partsList = selectedParts.map((ap, index) => {
        const part = availableParts.find(p => p.id === ap.part_id)
        return `${index + 1}. ${part?.name || 'Unknown Part'} - Pos:[${ap.position.join(',')}], Rot:[${ap.rotation.join(',')}], Scale:${ap.scale}`
      }).join('; ')
      
      const assemblyDescription = `Create assembly "${name.trim()}": ${description.trim()}. Combine these parts: ${partsList}. Keep it simple and clean.`

      // Use the same working endpoint as ModelGenerator
      const response = await axios.post(`${process.env.NEXT_PUBLIC_API_URL}/api/create-model`, {
        description: assemblyDescription,
        file_format: 'stl',
        assembly_mode: true
      })
      
      // Wait for completion using the same status update flow
      const generationId = response.data.generation_id
      await waitForAssemblyCompletion(generationId)
      
    } catch (error) {
      console.error('Failed to create assembly:', error)
      alert('Failed to create assembly. Please try again.')
    } finally {
      setIsCreating(false)
    }
  }

  const waitForAssemblyCompletion = async (generationId: string) => {
    return new Promise<void>((resolve, reject) => {
      const eventSource = new EventSource(`${process.env.NEXT_PUBLIC_API_URL}/api/stream/${generationId}`)
      
      eventSource.onmessage = (event) => {
        try {
          const statusData = JSON.parse(event.data)
          
          if (statusData.status === 'completed' && statusData.file_url) {
            // Create assembly object with the completed data
            const assembly: Assembly = {
              id: `assembly_${generationId}`,
              name: name.trim(),
              description: description.trim(),
              parts: selectedParts,
              file_url: statusData.file_url,
              filename: statusData.filename || 'assembly.stl',
              cadquery_code: statusData.cadquery_code || '',
              created_at: new Date().toISOString()
            }
            
            onAssemblyCreated(assembly)
            setName('')
            setDescription('')
            setSelectedParts([])
            onClose()
            eventSource.close()
            resolve()
          } else if (statusData.status === 'error') {
            eventSource.close()
            reject(new Error(statusData.message || 'Assembly generation failed'))
          }
        } catch (error) {
          console.error('Error parsing status update:', error)
        }
      }
      
      eventSource.onerror = () => {
        eventSource.close()
        reject(new Error('Connection error'))
      }
    })
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-6xl max-h-[90vh] overflow-y-auto">
        <h2 className="text-xl font-bold mb-4">Create New Assembly</h2>
        
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium mb-1">Assembly Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Door Assembly"
                className="w-full px-3 py-2 border rounded-md"
                required
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium mb-1">Description</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe how parts should be assembled..."
                className="w-full px-3 py-2 border rounded-md h-20"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Available Parts */}
            <div>
              <h3 className="font-medium mb-3">Available Parts</h3>
              <div className="border rounded-lg p-4 max-h-64 overflow-y-auto">
                {availableParts.length === 0 ? (
                  <p className="text-gray-500 text-center py-4">No parts available. Create parts first.</p>
                ) : (
                  <div className="space-y-2">
                    {availableParts.map(part => (
                      <div key={part.id} className="flex justify-between items-center p-2 border rounded hover:bg-gray-50">
                        <div>
                          <div className="font-medium">{part.name}</div>
                          <div className="text-sm text-gray-500">{part.category}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => addPart(part)}
                          className="px-3 py-1 bg-blue-600 text-white rounded text-sm hover:bg-blue-700"
                        >
                          Add
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Selected Parts */}
            <div>
              <h3 className="font-medium mb-3">Selected Parts ({selectedParts.length})</h3>
              <div className="border rounded-lg p-4 max-h-64 overflow-y-auto">
                {selectedParts.length === 0 ? (
                  <p className="text-gray-500 text-center py-4">No parts selected</p>
                ) : (
                  <div className="space-y-4">
                    {selectedParts.map((assemblyPart, index) => {
                      const part = availableParts.find(p => p.id === assemblyPart.part_id)
                      if (!part) return null

                      return (
                        <div key={index} className="border rounded p-3 bg-gray-50">
                          <div className="flex justify-between items-start mb-3">
                            <div>
                              <div className="font-medium">{part.name}</div>
                              <div className="text-sm text-gray-500">{part.category}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => removePart(index)}
                              className="text-red-600 hover:text-red-800"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-sm">
                            <div>
                              <label className="block text-xs font-medium mb-1">Position (mm)</label>
                              <div className="space-y-1">
                                <input
                                  type="number"
                                  value={assemblyPart.position[0]}
                                  onChange={(e) => updatePartPosition(index, 'x', parseFloat(e.target.value) || 0)}
                                  placeholder="X"
                                  className="w-full px-2 py-1 border rounded text-xs"
                                />
                                <input
                                  type="number"
                                  value={assemblyPart.position[1]}
                                  onChange={(e) => updatePartPosition(index, 'y', parseFloat(e.target.value) || 0)}
                                  placeholder="Y"
                                  className="w-full px-2 py-1 border rounded text-xs"
                                />
                                <input
                                  type="number"
                                  value={assemblyPart.position[2]}
                                  onChange={(e) => updatePartPosition(index, 'z', parseFloat(e.target.value) || 0)}
                                  placeholder="Z"
                                  className="w-full px-2 py-1 border rounded text-xs"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-xs font-medium mb-1">Rotation (deg)</label>
                              <div className="space-y-1">
                                <input
                                  type="number"
                                  value={assemblyPart.rotation[0]}
                                  onChange={(e) => updatePartRotation(index, 'x', parseFloat(e.target.value) || 0)}
                                  placeholder="X"
                                  className="w-full px-2 py-1 border rounded text-xs"
                                />
                                <input
                                  type="number"
                                  value={assemblyPart.rotation[1]}
                                  onChange={(e) => updatePartRotation(index, 'y', parseFloat(e.target.value) || 0)}
                                  placeholder="Y"
                                  className="w-full px-2 py-1 border rounded text-xs"
                                />
                                <input
                                  type="number"
                                  value={assemblyPart.rotation[2]}
                                  onChange={(e) => updatePartRotation(index, 'z', parseFloat(e.target.value) || 0)}
                                  placeholder="Z"
                                  className="w-full px-2 py-1 border rounded text-xs"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="mt-2">
                            <label className="block text-xs font-medium mb-1">Scale</label>
                            <input
                              type="number"
                              step="0.1"
                              min="0.1"
                              max="10"
                              value={assemblyPart.scale}
                              onChange={(e) => updatePartScale(index, parseFloat(e.target.value) || 1)}
                              className="w-full px-2 py-1 border rounded text-xs"
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
          
          <div className="flex gap-2 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border rounded-md hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isCreating || selectedParts.length === 0}
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
            >
              {isCreating ? 'Creating...' : 'Create Assembly'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function AssemblyBuilder() {
  const [assemblies, setAssemblies] = useState<Assembly[]>([])
  const [parts, setParts] = useState<Part[]>([])
  const [filteredAssemblies, setFilteredAssemblies] = useState<Assembly[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [selectedAssembly, setSelectedAssembly] = useState<Assembly | null>(null)
  const [loading, setLoading] = useState(true)

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    filterAssemblies()
  }, [assemblies, searchTerm])

  const loadData = async () => {
    try {
      // Load parts from localStorage (same as PartsLibrary)
      const savedParts = localStorage.getItem('cadcraft_parts')
      if (savedParts) {
        try {
          const parsedParts = JSON.parse(savedParts)
          setParts(parsedParts)
        } catch (error) {
          console.error('Error loading parts from localStorage:', error)
        }
      }
      
      // Load assemblies from backend
      const assembliesResponse = await axios.get(`${API_URL}/api/assemblies`)
      setAssemblies(assembliesResponse.data)
    } catch (error) {
      console.error('Failed to load data:', error)
    } finally {
      setLoading(false)
    }
  }

  const filterAssemblies = () => {
    let filtered = assemblies

    if (searchTerm) {
      filtered = filtered.filter(assembly =>
        assembly.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        assembly.description.toLowerCase().includes(searchTerm.toLowerCase())
      )
    }

    setFilteredAssemblies(filtered)
  }

  const handleAssemblyCreated = (newAssembly: Assembly) => {
    setAssemblies(prev => [newAssembly, ...prev])
  }

  const handleDownload = (assembly: Assembly) => {
    const url = `${API_URL}${assembly.file_url}`
    window.open(url, '_blank')
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-lg">Loading assemblies...</div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold">Assembly Builder</h1>
          <p className="text-gray-600">Combine parts into assemblies</p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          disabled={parts.length === 0}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Plus size={20} />
          Create Assembly
        </button>
      </div>

      {parts.length === 0 && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
          <p className="text-yellow-800">
            <strong>No parts available.</strong> Create some parts in the Parts Library first before building assemblies.
          </p>
        </div>
      )}

      {/* Search */}
      <div className="flex gap-4">
        <div className="flex-1">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
            <input
              type="text"
              placeholder="Search assemblies..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border rounded-md"
            />
          </div>
        </div>
      </div>

      {/* Assemblies Grid */}
      {filteredAssemblies.length === 0 ? (
        <div className="text-center py-12">
          <Package size={48} className="mx-auto text-gray-400 mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">No assemblies found</h3>
          <p className="text-gray-600 mb-4">
            {searchTerm 
              ? 'Try adjusting your search'
              : 'Create your first assembly to get started'
            }
          </p>
          {!searchTerm && parts.length > 0 && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              Create Assembly
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredAssemblies.map(assembly => (
            <div key={assembly.id} className="bg-white border rounded-lg p-4 hover:shadow-md transition-shadow">
              <div className="flex justify-between items-start mb-3">
                <div>
                  <h3 className="font-medium text-lg">{assembly.name}</h3>
                  <span className="text-sm text-gray-500">
                    {assembly.parts.length} part{assembly.parts.length !== 1 ? 's' : ''}
                  </span>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => setSelectedAssembly(assembly)}
                    className="p-1 text-gray-400 hover:text-blue-600"
                    title="Preview"
                  >
                    <Eye size={16} />
                  </button>
                  <button
                    onClick={() => handleDownload(assembly)}
                    className="p-1 text-gray-400 hover:text-green-600"
                    title="Download"
                  >
                    <Download size={16} />
                  </button>
                </div>
              </div>
              
              <p className="text-gray-600 text-sm mb-3 line-clamp-2">
                {assembly.description}
              </p>
              
              <div className="text-xs text-gray-500">
                Created: {new Date(assembly.created_at).toLocaleDateString()}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Assembly Preview Modal */}
      {selectedAssembly && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-6xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h2 className="text-xl font-bold">{selectedAssembly.name}</h2>
                <p className="text-gray-600">{selectedAssembly.description}</p>
              </div>
              <button
                onClick={() => setSelectedAssembly(null)}
                className="text-gray-400 hover:text-gray-600"
              >
                ✕
              </button>
            </div>
            
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <h3 className="font-medium mb-2">3D Assembly Preview</h3>
                <div className="border rounded-lg h-64">
                  <AssemblyViewer 
                    fileUrl={`${API_URL}${selectedAssembly.file_url}`}
                    filename={selectedAssembly.filename}
                    onDownload={() => handleDownload(selectedAssembly)}
                    isAssembly={true}
                  />
                </div>
              </div>
              
              <div>
                <h3 className="font-medium mb-2">Assembly Details</h3>
                <div className="space-y-2 text-sm">
                  <div><strong>ID:</strong> {selectedAssembly.id}</div>
                  <div><strong>Parts:</strong> {selectedAssembly.parts.length}</div>
                  <div><strong>Created:</strong> {new Date(selectedAssembly.created_at).toLocaleString()}</div>
                </div>
                
                <div className="mt-4">
                  <h4 className="font-medium mb-2">Parts in Assembly:</h4>
                  <div className="space-y-2">
                    {selectedAssembly.parts.map((assemblyPart, index) => {
                      const part = parts.find(p => p.id === assemblyPart.part_id)
                      return (
                        <div key={index} className="p-2 bg-gray-50 rounded text-xs">
                          <div className="font-medium">{part?.name || 'Unknown Part'}</div>
                          <div>Position: ({assemblyPart.position.join(', ')})</div>
                          <div>Rotation: ({assemblyPart.rotation.join(', ')}°)</div>
                          <div>Scale: {assemblyPart.scale}</div>
                        </div>
                      )
                    })}
                  </div>
                </div>
                
                <div className="mt-4">
                  <button
                    onClick={() => handleDownload(selectedAssembly)}
                    className="w-full px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                  >
                    Download Assembly STL
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Assembly Modal */}
      <CreateAssemblyModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onAssemblyCreated={handleAssemblyCreated}
        availableParts={parts}
      />
    </div>
  )
}
