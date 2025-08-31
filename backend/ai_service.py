import os
import json
import asyncio
import re
import ast
from typing import Optional, Dict, List, Tuple
import httpx
from anthropic import Anthropic

class AIService:
    def __init__(self):
        # Check for API keys - prefer Claude, fallback to Gemini
        self.anthropic_api_key = os.getenv("ANTHROPIC_API_KEY")
        self.gemini_api_key = os.getenv("GEMINI_API_KEY")
        
        if self.anthropic_api_key:
            self.client = Anthropic(api_key=self.anthropic_api_key)
            self.api_type = "claude"
            print("✅ Using Claude API")
        elif self.gemini_api_key:
            self.api_type = "gemini"
            print("✅ Using Gemini API")
        else:
            raise ValueError("Either ANTHROPIC_API_KEY or GEMINI_API_KEY environment variable is required")
    
    async def generate_cadquery_code(self, description: str, assembly_mode: bool = False, error_context: Optional[Dict] = None) -> Optional[str]:
        """Generate CADQuery code from user description using Claude or Gemini with error correction"""
        
        # If we have error context, use targeted fixing instead of full regeneration
        if error_context:
            return await self._fix_code_with_context(description, error_context, assembly_mode)
        
        prompt = self._build_cadquery_prompt(description, assembly_mode)
        
        # Add optimized requirements for speed and positioning
        prompt += """

CRITICAL SPEED & POSITIONING REQUIREMENTS:
- Generate FAST, EFFICIENT code (avoid complex operations)
- Models MUST be centered at origin (0,0,0)
- Use small-to-medium dimensions (5-50mm) for optimal viewing
- Avoid complex unions, sweeps, or heavy operations
- Keep code under 30 lines for faster execution

POSITIONING FIXES:
- ALWAYS center models: result = result.translate((0, 0, 0))
- Use reasonable dimensions to avoid viewer distance issues
- Place models on XY plane (Z=0 or slightly above)

FAST EXPORT REQUIREMENTS:
- ALWAYS use: cq.exporters.export(result, "filename.stl", exportType="STL")
- Export both STEP and STL formats

SPEED OPTIMIZATION:
- Use basic operations: box(), cylinder(), circle(), extrude()
- Avoid complex fillets, chamfers, or patterns
- Keep geometry simple for fast generation
"""
        
        try:
            if self.api_type == "claude":
                code = await self._generate_with_claude(prompt)
            elif self.api_type == "gemini":
                code = await self._generate_with_gemini(prompt)
            else:
                raise ValueError(f"Unknown API type: {self.api_type}")
            
            # Validate the generated code before returning
            if code:
                validation_result = self._validate_cadquery_code(code)
                if not validation_result['is_valid']:
                    print(f"Generated code has issues: {validation_result['errors']}")
                    # Try to fix common issues automatically
                    fixed_code = self._auto_fix_common_issues(code, validation_result['errors'])
                    if fixed_code:
                        return fixed_code
            
            return code
            
        except Exception as e:
            print(f"Error generating CADQuery code: {e}")
            # Fallback to a simple gear generation
            return self._generate_fallback_gear_code()
    
    async def _generate_with_claude(self, prompt: str) -> Optional[str]:
        """Generate code using Claude API with optimized settings"""
        try:
            # Run the synchronous API call in a thread pool
            loop = asyncio.get_event_loop()
            response = await loop.run_in_executor(
                None,
                lambda: self.client.messages.create(
                    model="claude-3-5-sonnet-20241022",  # Faster model
                    max_tokens=1200,  # Optimized for speed
create the                    temperature=0.0,  # More deterministic
                    messages=[
                        {
                            "role": "user",
                            "content": prompt
                        }
                    ]
                )
            )
            
            # Extract code from response
            content = response.content[0].text
            code = self._extract_code_from_response(content)
            return code
        except Exception as e:
            print(f"Claude API error: {e}")
            # Fallback to a simple gear generation
            return self._generate_fallback_gear_code()
    
    async def _generate_with_gemini(self, prompt: str) -> Optional[str]:
        """Generate code using Gemini API"""
        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={self.gemini_api_key}"
        
        payload = {
            "contents": [
                {
                    "parts": [
                        {
                            "text": prompt
                        }
                    ]
                }
            ],
            "generationConfig": {
                "temperature": 0.1,
                "maxOutputTokens": 4000,
            }
        }
        
        async with httpx.AsyncClient() as client:
            response = await client.post(url, json=payload)
            response.raise_for_status()
            
            data = response.json()
            content = data["candidates"][0]["content"]["parts"][0]["text"]
            code = self._extract_code_from_response(content)
            return code
    
    def _build_cadquery_prompt(self, description: str, assembly_mode: bool = False) -> str:
        """Build simple, reliable prompt for CADQuery code generation"""
        
        if assembly_mode:
            return f"""Generate CADQuery ASSEMBLY code for: {description}

ASSEMBLY RULES:
1. Create multiple parts first
2. Then assemble them using cq.Assembly()
3. Use proper positioning with cq.Location()
4. Name each part clearly
5. Keep parts simple and reliable

ASSEMBLY EXAMPLE:
```python
import cadquery as cq

# Part 1: Base plate
base = cq.Workplane("XY").box(50, 50, 5).faces(">Z").workplane().pushPoints([(-15,-15), (15,-15), (-15,15), (15,15)]).hole(5)

# Part 2: Bolt
bolt_shaft = cq.Workplane("XY").circle(2.5).extrude(20)
bolt_head = cq.Workplane("XY").circle(5).extrude(3)
bolt = bolt_shaft.union(bolt_head)

# Part 3: Nut
nut = cq.Workplane("XY").polygon(6, 8).extrude(5).faces(">Z").workplane().hole(5)

# Create Assembly
assembly = cq.Assembly()
assembly.add(base, name="base")
assembly.add(bolt, name="bolt", loc=cq.Location((0, 0, 5)))
assembly.add(nut, name="nut", loc=cq.Location((0, 0, 25)))

# Export assembly
cq.exporters.export(assembly, "assembly.step")
cq.exporters.export(assembly, "assembly.stl")

# Export individual parts for better visualization
cq.exporters.export(base, "part_base.stl")
cq.exporters.export(bolt, "part_bolt.stl")
cq.exporters.export(nut, "part_nut.stl")
```

Generate assembly for: {description}

IMPORTANT: After creating the assembly, add assembly instructions as comments:
# ASSEMBLY INSTRUCTIONS:
# 1. Place [part_name] at [position]
# 2. Align [part_name] with [reference]
# 3. Secure [part_name] using [method]
"""
        else:
            return f"""Generate OPTIMIZED CADQuery code for: {description}

IMPORTANT OPTIMIZATION RULES:
1. Create models centered at origin (0,0,0) for proper viewer positioning
2. Use reasonable dimensions (10-100mm) - not too large or small
3. Keep complexity moderate for faster generation
4. Always center the model using .translate() if needed

POSITIONING REQUIREMENTS:
- Models must be centered at origin (0,0,0)
- Use .translate() to center if model is offset
- Avoid extremely large coordinates that push model far from viewer

EXAMPLE WITH PROPER CENTERING:
```python
import cadquery as cq

# Create shape
shape = cq.Workplane("XY").box(30, 20, 10)

# Center at origin if needed
result = shape.translate((0, 0, 0))

# Export with proper format
cq.exporters.export(result, "output.step")
cq.exporters.export(result, "output.stl", exportType="STL")
```

Generate CENTERED code for: {description}
CRITICAL CENTERING REQUIREMENTS:
- Models MUST be positioned at origin (0,0,0)
- Use .translate((0,0,0)) to center if needed
- Avoid large coordinates that push model away from viewer
- Keep dimensions reasonable (10-100mm)

EXPORT REQUIREMENTS:
- Always export as STEP file: cq.exporters.export(result, "filename.step")
- Always export as STL: cq.exporters.export(result, "filename.stl", exportType="STL")
- Use descriptive filenames

EXAMPLE PATTERNS:

1. Basic Box with Hole (CENTERED):
```python
import cadquery as cq

# Create box centered at origin
result = (
    cq.Workplane("XY")
    .box(50, 20, 5)
    .faces(">Z").workplane()
    .hole(5)
    .translate((0, 0, 0))  # Ensure centered
)

cq.exporters.export(result, "bracket.step")
cq.exporters.export(result, "bracket.stl", exportType="STL")
```

2. Cylinder with Through Hole (CENTERED):
```python
import cadquery as cq

# Create cylinder centered at origin
result = (
    cq.Workplane("XY")
    .cylinder(20, 15)
    .faces(">Z").workplane()
    .hole(10)
    .translate((0, 0, 0))  # Ensure centered
)

cq.exporters.export(result, "cylinder.step")
cq.exporters.export(result, "cylinder.stl", exportType="STL")
```

3. Complex Shape with Fillets:
```python
import cadquery as cq

result = (
    cq.Workplane("XY")
    .box(100, 50, 30)
    .edges("|Z").fillet(5)
    .faces(">Z").workplane()
    .rect(80, 30)
    .cutBlind(-10)
)

cq.exporters.export(result, "box.step")
```

4. L-Shaped Bracket:
```python
import cadquery as cq

# Create L-shape using union
base = cq.Workplane("XY").box(40, 5, 20)
arm = cq.Workplane("XY").box(5, 30, 20).translate((17.5, 12.5, 0))

result = base.union(arm)
cq.exporters.export(result, "bracket.step")
```

5. Gear (simplified):
```python
import cadquery as cq
import math

def create_gear(teeth=20, diameter=50, thickness=10):
    # Create gear profile
    result = cq.Workplane("XY")
    
    # Outer cylinder
    outer = cq.Workplane("XY").cylinder(thickness, diameter/2)
    
    # Inner hole
    inner = cq.Workplane("XY").cylinder(thickness, diameter/4)
    
    result = outer.cut(inner)
    
    # Add simple teeth (simplified)
    for i in range(teeth):
        angle = i * 360 / teeth
        x = (diameter/2 + 2) * math.cos(math.radians(angle))
        y = (diameter/2 + 2) * math.sin(math.radians(angle))
        
        tooth = cq.Workplane("XY").box(2, 4, thickness).translate((x, y, 0))
        result = result.union(tooth)
    
    return result

result = create_gear(20, 50, 10)
cq.exporters.export(result, "gear.step")
```

IMPORTANT GUIDELINES:
- Always import cadquery as cq
- Use proper workplane orientations ("XY", "XZ", "YZ")
- Handle dimensions in millimeters
- Create manufacturable geometry (avoid zero-thickness features)
- Use appropriate tolerances
- Add comments for complex operations
- Validate geometry before export

Generate ONLY the Python code, no explanations or markdown formatting. The code should be ready to execute directly."""

    def _extract_code_from_response(self, response: str) -> Optional[str]:
        """Extract Python code from AI response"""
        try:
            # Look for code blocks
            if "```python" in response:
                start = response.find("```python") + 9
                end = response.find("```", start)
                if end != -1:
                    return response[start:end].strip()
            
            # Look for code blocks without language specification
            if "```" in response:
                start = response.find("```") + 3
                end = response.find("```", start)
                if end != -1:
                    code = response[start:end].strip()
                    # Check if it looks like Python code
                    if "import cadquery" in code or "cq.Workplane" in code:
                        return code
            
            # If no code blocks, return the whole response if it contains CADQuery
            if "import cadquery" in response or "cq.Workplane" in response:
                return response.strip()
            
            return None
            
        except Exception as e:
            print(f"Error extracting code: {e}")
            return None
    
    def _generate_fallback_gear_code(self) -> str:
        """Generate a simple gear as fallback when API fails"""
        return '''import cadquery as cq
import math

def create_gear(teeth=24, diameter=50, thickness=10):
    """Create a simple gear with specified parameters"""
    # Create gear profile
    result = cq.Workplane("XY")
    
    # Outer cylinder
    outer = cq.Workplane("XY").cylinder(thickness, diameter/2)
    
    # Inner hole
    inner = cq.Workplane("XY").cylinder(thickness, diameter/4)
    
    result = outer.cut(inner)
    
    # Add simple teeth (simplified)
    for i in range(teeth):
        angle = i * 360 / teeth
        x = (diameter/2 + 2) * math.cos(math.radians(angle))
        y = (diameter/2 + 2) * math.sin(math.radians(angle))
        
        tooth = cq.Workplane("XY").box(2, 4, thickness).translate((x, y, 0))
        result = result.union(tooth)
    
    return result

# Generate the gear
result = create_gear(24, 50, 10)
cq.exporters.export(result, "gear.step")
'''
    
    async def _fix_code_with_context(self, description: str, error_context: Dict, assembly_mode: bool = False) -> Optional[str]:
        """Fix code using error context instead of full regeneration"""
        original_code = error_context.get('original_code', '')
        error_message = error_context.get('error_message', '')
        error_type = error_context.get('error_type', 'unknown')
        
        # Build targeted fix prompt
        fix_prompt = f"""TARGETED CODE FIX REQUIRED

ORIGINAL WORKING CODE:
```python
{original_code}
```

ERROR ENCOUNTERED:
Type: {error_type}
Message: {error_message}

TASK: Fix ONLY the specific error in the code above. DO NOT rewrite the entire code.
Preserve all the good parts and make minimal changes to fix the issue.

COMMON FIXES:
1. Syntax errors: Fix brackets, parentheses, indentation
2. Import errors: Add missing imports
3. Method errors: Fix method names or parameters
4. Export errors: Fix export statements
5. Variable errors: Fix undefined variables

RETURN: Only the corrected Python code, no explanations.

FIXED CODE:
```python"""
        
        try:
            if self.api_type == "claude":
                fixed_code = await self._generate_with_claude(fix_prompt)
            elif self.api_type == "gemini":
                fixed_code = await self._generate_with_gemini(fix_prompt)
            else:
                raise ValueError(f"Unknown API type: {self.api_type}")
            
            return fixed_code
            
        except Exception as e:
            print(f"Error fixing code: {e}")
            return None
    
    def _validate_cadquery_code(self, code: str) -> Dict:
        """Validate CADQuery code for common issues"""
        errors = []
        warnings = []
        
        try:
            # Check if code can be parsed as Python
            ast.parse(code)
        except SyntaxError as e:
            errors.append(f"Syntax error: {e}")
            return {'is_valid': False, 'errors': errors, 'warnings': warnings}
        
        # Check for required imports
        if 'import cadquery' not in code and 'import cq' not in code:
            errors.append("Missing CADQuery import")
        
        # Check for result variable
        if 'result =' not in code and 'result=' not in code:
            warnings.append("No 'result' variable found - may cause export issues")
        
        # Check for export statements
        if 'cq.exporters.export' not in code:
            warnings.append("No export statement found")
        
        # Check for common method issues
        common_issues = [
            ('workplane()', 'Should be .workplane()'),
            ('Workplane()', 'Should be cq.Workplane()'),
            ('export(', 'Should be cq.exporters.export(')
        ]
        
        for issue, fix in common_issues:
            if issue in code:
                warnings.append(f"Potential issue: {issue} - {fix}")
        
        return {
            'is_valid': len(errors) == 0,
            'errors': errors,
            'warnings': warnings
        }
    
    def _auto_fix_common_issues(self, code: str, errors: List[str]) -> Optional[str]:
        """Automatically fix common code issues"""
        fixed_code = code
        
        # Fix missing CADQuery import
        if "Missing CADQuery import" in str(errors):
            if 'import cadquery' not in fixed_code:
                fixed_code = 'import cadquery as cq\n' + fixed_code
        
        # Fix common method issues
        fixes = {
            'workplane()': '.workplane()',
            'Workplane(': 'cq.Workplane(',
            'export(': 'cq.exporters.export(',
            'exporters.export(': 'cq.exporters.export('
        }
        
        for wrong, correct in fixes.items():
            if wrong in fixed_code and correct not in fixed_code:
                fixed_code = fixed_code.replace(wrong, correct)
        
        # Validate the fixed code
        validation = self._validate_cadquery_code(fixed_code)
        if validation['is_valid']:
            return fixed_code
        
        return None
    
    def analyze_execution_error(self, code: str, error_message: str) -> Dict:
        """Analyze execution error and provide context for fixing"""
        error_type = 'unknown'
        
        # Categorize error types
        if 'SyntaxError' in error_message:
            error_type = 'syntax'
        elif 'NameError' in error_message:
            error_type = 'undefined_variable'
        elif 'AttributeError' in error_message:
            error_type = 'method_error'
        elif 'ImportError' in error_message or 'ModuleNotFoundError' in error_message:
            error_type = 'import_error'
        elif 'TypeError' in error_message:
            error_type = 'type_error'
        
        return {
            'original_code': code,
            'error_message': error_message,
            'error_type': error_type,
            'timestamp': asyncio.get_event_loop().time()
        }
