"use client"

import React, { useState } from 'react'
import { Package, Wrench, Layers, Home } from 'lucide-react'
import ModelGenerator from './ModelGenerator'
import PartsLibrary from './PartsLibrary'
import AssemblyBuilder from './AssemblyBuilder'

type TabType = 'home' | 'parts' | 'assemblies'

export default function AppTabs() {
  const [activeTab, setActiveTab] = useState<TabType>('home')

  const tabs = [
    {
      id: 'home' as TabType,
      name: 'Quick Generate',
      icon: Home,
      description: 'Generate single models quickly'
    },
    {
      id: 'parts' as TabType,
      name: 'Parts Library',
      icon: Package,
      description: 'Create and manage individual parts'
    },
    {
      id: 'assemblies' as TabType,
      name: 'Assembly Builder',
      icon: Wrench,
      description: 'Combine parts into assemblies'
    }
  ]

  const renderContent = () => {
    switch (activeTab) {
      case 'home':
        return <ModelGenerator />
      case 'parts':
        return <PartsLibrary />
      case 'assemblies':
        return <AssemblyBuilder />
      default:
        return <ModelGenerator />
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">CadCraft</h1>
              <p className="text-sm text-gray-600">AI-Powered 3D Model Generation</p>
            </div>
            <div className="flex items-center space-x-4">
              <div className="text-sm text-gray-500">
                {tabs.find(tab => tab.id === activeTab)?.description}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="bg-white border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav className="flex space-x-8">
            {tabs.map((tab) => {
              const Icon = tab.icon
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center space-x-2 py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === tab.id
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <Icon size={20} />
                  <span>{tab.name}</span>
                </button>
              )
            })}
          </nav>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {renderContent()}
      </div>
    </div>
  )
}

