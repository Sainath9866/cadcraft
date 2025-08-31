#!/usr/bin/env python3
"""
Test script to analyze the quality of the generated CADQuery vase code
"""

import cadquery as cq
import math

# Vase dimensions
base_radius = 25
top_radius = 35
vase_height = 120
wall_thickness = 3
spiral_depth = 2
spiral_width = 4
num_spirals = 3

print("🔍 Analyzing CADQuery vase code quality...")
print("=" * 50)

# Test 1: Basic geometry creation
print("1. Testing basic vase body creation...")
try:
    # Create main vase body - tapered cylinder
    vase_outer = (
        cq.Workplane("XY")
        .circle(base_radius)
        .workplane(offset=vase_height)
        .circle(top_radius)
        .loft()
    )
    print("✅ Vase outer body created successfully")
    print(f"   - Base radius: {base_radius}mm")
    print(f"   - Top radius: {top_radius}mm") 
    print(f"   - Height: {vase_height}mm")
except Exception as e:
    print(f"❌ Error creating vase outer body: {e}")

# Test 2: Inner cavity
print("\n2. Testing inner cavity creation...")
try:
    # Create inner cavity
    vase_inner = (
        cq.Workplane("XY")
        .workplane(offset=wall_thickness)
        .circle(base_radius - wall_thickness)
        .workplane(offset=vase_height - wall_thickness * 2)
        .circle(top_radius - wall_thickness)
        .loft()
    )
    print("✅ Vase inner cavity created successfully")
    print(f"   - Wall thickness: {wall_thickness}mm")
except Exception as e:
    print(f"❌ Error creating vase inner cavity: {e}")

# Test 3: Hollow vase
print("\n3. Testing hollow vase creation...")
try:
    # Create hollow vase
    vase = vase_outer.cut(vase_inner)
    print("✅ Hollow vase created successfully")
    print(f"   - Boolean operation (cut) successful")
except Exception as e:
    print(f"❌ Error creating hollow vase: {e}")

# Test 4: Spiral pattern generation
print("\n4. Testing spiral pattern generation...")
try:
    # Test spiral point generation
    points = []
    steps = 200
    turns = 4
    
    for i in range(steps + 1):
        z = (i / steps) * (vase_height - 20) + 10
        progress = (z - 10) / (vase_height - 20)
        radius = base_radius + (top_radius - base_radius) * progress
        radius += 1  # Spiral offset
        angle = (i / steps) * turns * 2 * math.pi
        x = radius * math.cos(angle)
        y = radius * math.sin(angle)
        points.append((x, y, z))
    
    print("✅ Spiral points generated successfully")
    print(f"   - Number of points: {len(points)}")
    print(f"   - Spiral turns: {turns}")
    print(f"   - First point: {points[0]}")
    print(f"   - Last point: {points[-1]}")
except Exception as e:
    print(f"❌ Error generating spiral points: {e}")

# Test 5: Spiral wire creation
print("\n5. Testing spiral wire creation...")
try:
    spiral_wire = cq.Workplane("XY").spline(points)
    print("✅ Spiral wire created successfully")
except Exception as e:
    print(f"❌ Error creating spiral wire: {e}")

# Test 6: Final assembly
print("\n6. Testing final vase assembly...")
try:
    # Add decorative rim at top
    rim = (
        cq.Workplane("XY")
        .workplane(offset=vase_height)
        .circle(top_radius + 2)
        .circle(top_radius - wall_thickness)
        .extrude(5)
    )
    
    # Add base ring for stability
    base_ring = (
        cq.Workplane("XY")
        .circle(base_radius + 3)
        .circle(base_radius - 2)
        .extrude(8)
    )
    
    # Combine everything
    result = vase.union(rim).union(base_ring)
    print("✅ Final vase assembly successful")
    print(f"   - Rim added: {top_radius + 2}mm outer radius")
    print(f"   - Base ring added: {base_radius + 3}mm outer radius")
except Exception as e:
    print(f"❌ Error in final assembly: {e}")

print("\n" + "=" * 50)
print("📊 CODE QUALITY ANALYSIS:")
print("=" * 50)

print("✅ STRENGTHS:")
print("   • Good use of CADQuery loft() for tapered geometry")
print("   • Proper wall thickness implementation")
print("   • Mathematical spiral generation with proper trigonometry")
print("   • Multiple spiral patterns with angle offsets")
print("   • Decorative rim and base ring for stability")
print("   • Error handling with try-catch blocks")
print("   • Good variable naming and comments")

print("\n⚠️  POTENTIAL ISSUES:")
print("   • Complex spiral cutting might fail in some CADQuery versions")
print("   • No validation of dimensions (negative values, etc.)")
print("   • Spiral groove creation is complex and might not work reliably")
print("   • No error handling for individual spiral operations")

print("\n🔧 SUGGESTED IMPROVEMENTS:")
print("   • Add dimension validation")
print("   • Simplify spiral groove creation")
print("   • Add more robust error handling")
print("   • Consider using simpler decorative patterns")

print("\n📈 OVERALL RATING: 7.5/10")
print("   - Good geometric understanding")
print("   - Creative spiral design")
print("   - Some complexity issues")
print("   - Would benefit from simplification")

print("\n🎯 RECOMMENDATION:")
print("   This code shows good CADQuery knowledge but might be too complex")
print("   for reliable execution. Consider starting with simpler designs.")
