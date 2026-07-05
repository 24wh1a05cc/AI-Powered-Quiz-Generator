"""
AI-Powered Quiz Generator - PowerPoint Parser
Extracts text content from .pptx files for AI quiz generation
"""

import sys
import json
import re

try:
    from pptx import Presentation
except ImportError:
    print(json.dumps({"error": "python-pptx not installed. Run: pip install python-pptx"}))
    sys.exit(1)


def extract_text_from_pptx(file_path):
    """
    Extract all text content from a PowerPoint file.
    
    Args:
        file_path (str): Path to the .pptx file
        
    Returns:
        dict: Contains slide_count, content (list of slide texts), and preview
    """
    try:
        prs = Presentation(file_path)
        slides_content = []
        
        for slide_num, slide in enumerate(prs.slides, 1):
            slide_texts = []
            
            # Extract text from all shapes in the slide
            for shape in slide.shapes:
                if shape.has_text_frame:
                    for paragraph in shape.text_frame.paragraphs:
                        text = paragraph.text.strip()
                        if text:
                            slide_texts.append(text)
                
                # Extract text from tables
                if shape.has_table:
                    table = shape.table
                    for row in table.rows:
                        row_texts = []
                        for cell in row.cells:
                            cell_text = cell.text.strip()
                            if cell_text:
                                row_texts.append(cell_text)
                        if row_texts:
                            slide_texts.append(" | ".join(row_texts))
            
            if slide_texts:
                slides_content.append({
                    "slide_number": slide_num,
                    "text": "\n".join(slide_texts)
                })
        
        # Combine all content
        full_content = "\n\n".join([s["text"] for s in slides_content])
        
        # Create a preview (first 500 chars of first few slides)
        preview_parts = []
        char_count = 0
        for s in slides_content[:3]:
            slide_preview = f"[Slide {s['slide_number']}]\n{s['text'][:300]}"
            preview_parts.append(slide_preview)
            char_count += len(slide_preview)
            if char_count > 800:
                break
        
        preview = "\n\n".join(preview_parts)
        if len(full_content) > len(preview):
            preview += "\n\n... (content truncated for preview)"
        
        return {
            "success": True,
            "slideCount": len(slides_content),
            "content": full_content,
            "preview": preview,
            "slides": slides_content
        }
        
    except Exception as e:
        return {
            "success": False,
            "error": f"Failed to parse PowerPoint file: {str(e)}"
        }


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"error": "No file path provided"}))
        sys.exit(1)
    
    file_path = sys.argv[1]
    result = extract_text_from_pptx(file_path)
    print(json.dumps(result))