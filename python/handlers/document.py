"""
文档处理器
支持 PDF、Word、Excel 的解析和创建
"""

import os
from typing import Any, Dict, List, Optional
from io import BytesIO


class DocumentHandler:
    """文档处理器"""

    def parse_pdf(self, file_path: str) -> Dict[str, Any]:
        """解析 PDF 文件"""
        try:
            from PyPDF2 import PdfReader
        except ImportError:
            raise ImportError("请安装 PyPDF2: pip install PyPDF2")

        if not os.path.exists(file_path):
            raise FileNotFoundError(f"文件不存在: {file_path}")

        reader = PdfReader(file_path)

        pages = []
        full_text = []

        for i, page in enumerate(reader.pages):
            text = page.extract_text() or ""
            pages.append({
                'page_number': i + 1,
                'text': text,
                'char_count': len(text)
            })
            full_text.append(text)

        metadata = {}
        if reader.metadata:
            metadata = {
                'title': reader.metadata.get('/Title', ''),
                'author': reader.metadata.get('/Author', ''),
                'subject': reader.metadata.get('/Subject', ''),
                'creator': reader.metadata.get('/Creator', ''),
            }

        return {
            'file_path': file_path,
            'page_count': len(reader.pages),
            'metadata': metadata,
            'pages': pages,
            'full_text': '\n\n'.join(full_text),
            'total_chars': sum(p['char_count'] for p in pages)
        }

    def parse_word(self, file_path: str) -> Dict[str, Any]:
        """解析 Word 文档"""
        try:
            from docx import Document
        except ImportError:
            raise ImportError("请安装 python-docx: pip install python-docx")

        if not os.path.exists(file_path):
            raise FileNotFoundError(f"文件不存在: {file_path}")

        doc = Document(file_path)

        paragraphs = []
        full_text = []

        for para in doc.paragraphs:
            if para.text.strip():
                paragraphs.append({
                    'text': para.text,
                    'style': para.style.name if para.style else 'Normal'
                })
                full_text.append(para.text)

        # 提取表格
        tables = []
        for table in doc.tables:
            table_data = []
            for row in table.rows:
                row_data = [cell.text for cell in row.cells]
                table_data.append(row_data)
            tables.append(table_data)

        # 提取核心属性
        properties = {}
        if doc.core_properties:
            properties = {
                'title': doc.core_properties.title or '',
                'author': doc.core_properties.author or '',
                'subject': doc.core_properties.subject or '',
                'created': str(doc.core_properties.created) if doc.core_properties.created else '',
                'modified': str(doc.core_properties.modified) if doc.core_properties.modified else '',
            }

        return {
            'file_path': file_path,
            'paragraph_count': len(paragraphs),
            'table_count': len(tables),
            'properties': properties,
            'paragraphs': paragraphs,
            'tables': tables,
            'full_text': '\n\n'.join(full_text),
            'total_chars': len('\n'.join(full_text))
        }

    def parse_excel(self, file_path: str, sheet_name: Optional[str] = None) -> Dict[str, Any]:
        """解析 Excel 文件"""
        try:
            import pandas as pd
        except ImportError:
            raise ImportError("请安装 pandas: pip install pandas openpyxl")

        if not os.path.exists(file_path):
            raise FileNotFoundError(f"文件不存在: {file_path}")

        # 读取所有工作表名
        xl = pd.ExcelFile(file_path)
        sheet_names = xl.sheet_names

        sheets = {}

        if sheet_name:
            # 只读取指定工作表
            df = pd.read_excel(file_path, sheet_name=sheet_name)
            sheets[sheet_name] = {
                'columns': list(df.columns),
                'row_count': len(df),
                'dtypes': {col: str(dtype) for col, dtype in df.dtypes.items()},
                'preview': df.head(10).fillna('').to_dict(orient='records')
            }
        else:
            # 读取所有工作表
            for name in sheet_names:
                df = pd.read_excel(file_path, sheet_name=name)
                sheets[name] = {
                    'columns': list(df.columns),
                    'row_count': len(df),
                    'dtypes': {col: str(dtype) for col, dtype in df.dtypes.items()},
                    'preview': df.head(10).fillna('').to_dict(orient='records')
                }

        return {
            'file_path': file_path,
            'sheet_names': sheet_names,
            'sheet_count': len(sheet_names),
            'sheets': sheets
        }

    def create_word(
        self,
        file_path: str,
        content: List[Dict[str, Any]]
    ) -> Dict[str, Any]:
        """
        创建 Word 文档
        content: [
            {'type': 'heading', 'level': 1, 'text': '标题'},
            {'type': 'paragraph', 'text': '正文内容'},
            {'type': 'table', 'data': [['A', 'B'], ['1', '2']]},
            {'type': 'list', 'items': ['项目1', '项目2'], 'ordered': False}
        ]
        """
        try:
            from docx import Document
            from docx.shared import Inches, Pt
            from docx.enum.text import WD_ALIGN_PARAGRAPH
        except ImportError:
            raise ImportError("请安装 python-docx: pip install python-docx")

        doc = Document()

        for item in content:
            item_type = item.get('type', 'paragraph')

            if item_type == 'heading':
                level = item.get('level', 1)
                doc.add_heading(item['text'], level=level)

            elif item_type == 'paragraph':
                para = doc.add_paragraph(item['text'])
                if item.get('bold'):
                    for run in para.runs:
                        run.bold = True
                if item.get('align') == 'center':
                    para.alignment = WD_ALIGN_PARAGRAPH.CENTER

            elif item_type == 'table':
                data = item['data']
                if data:
                    table = doc.add_table(rows=len(data), cols=len(data[0]))
                    table.style = 'Table Grid'
                    for i, row in enumerate(data):
                        for j, cell in enumerate(row):
                            table.cell(i, j).text = str(cell)

            elif item_type == 'list':
                items = item.get('items', [])
                ordered = item.get('ordered', False)
                for list_item in items:
                    if ordered:
                        doc.add_paragraph(list_item, style='List Number')
                    else:
                        doc.add_paragraph(list_item, style='List Bullet')

            elif item_type == 'page_break':
                doc.add_page_break()

        doc.save(file_path)

        return {
            'file_path': file_path,
            'element_count': len(content)
        }

    def create_pdf(
        self,
        file_path: str,
        content: List[Dict[str, Any]],
        page_size: str = 'A4'
    ) -> Dict[str, Any]:
        """
        创建 PDF 文档
        content: [
            {'type': 'title', 'text': '标题'},
            {'type': 'paragraph', 'text': '正文'},
            {'type': 'table', 'data': [['A', 'B'], ['1', '2']]},
        ]
        """
        try:
            from reportlab.lib.pagesizes import A4, letter
            from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
            from reportlab.lib.units import inch
            from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak
            from reportlab.lib import colors
            from reportlab.pdfbase import pdfmetrics
            from reportlab.pdfbase.ttfonts import TTFont
        except ImportError:
            raise ImportError("请安装 reportlab: pip install reportlab")

        # 页面大小
        page_sizes = {'A4': A4, 'letter': letter}
        size = page_sizes.get(page_size, A4)

        doc = SimpleDocTemplate(file_path, pagesize=size)
        styles = getSampleStyleSheet()

        # 创建中文样式（如果有中文字体）
        try:
            # 尝试注册中文字体
            font_paths = [
                '/System/Library/Fonts/PingFang.ttc',  # macOS
                '/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf',  # Linux
                'C:\\Windows\\Fonts\\msyh.ttc',  # Windows
            ]
            for font_path in font_paths:
                if os.path.exists(font_path):
                    pdfmetrics.registerFont(TTFont('Chinese', font_path))
                    styles.add(ParagraphStyle(
                        name='ChineseNormal',
                        fontName='Chinese',
                        fontSize=12,
                        leading=18
                    ))
                    styles.add(ParagraphStyle(
                        name='ChineseTitle',
                        fontName='Chinese',
                        fontSize=24,
                        leading=30,
                        spaceAfter=20
                    ))
                    break
        except Exception:
            pass  # 如果字体注册失败，使用默认字体

        story = []

        for item in content:
            item_type = item.get('type', 'paragraph')

            if item_type == 'title':
                style = styles.get('ChineseTitle', styles['Title'])
                story.append(Paragraph(item['text'], style))
                story.append(Spacer(1, 12))

            elif item_type == 'heading':
                level = item.get('level', 1)
                style_name = f'Heading{min(level, 6)}'
                story.append(Paragraph(item['text'], styles[style_name]))
                story.append(Spacer(1, 6))

            elif item_type == 'paragraph':
                style = styles.get('ChineseNormal', styles['Normal'])
                story.append(Paragraph(item['text'], style))
                story.append(Spacer(1, 6))

            elif item_type == 'table':
                data = item['data']
                if data:
                    table = Table(data)
                    table.setStyle(TableStyle([
                        ('BACKGROUND', (0, 0), (-1, 0), colors.grey),
                        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
                        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
                        ('FONTSIZE', (0, 0), (-1, -1), 10),
                        ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
                        ('BACKGROUND', (0, 1), (-1, -1), colors.beige),
                        ('GRID', (0, 0), (-1, -1), 1, colors.black)
                    ]))
                    story.append(table)
                    story.append(Spacer(1, 12))

            elif item_type == 'page_break':
                story.append(PageBreak())

            elif item_type == 'spacer':
                height = item.get('height', 12)
                story.append(Spacer(1, height))

        doc.build(story)

        return {
            'file_path': file_path,
            'element_count': len(content)
        }

    def create_excel(
        self,
        file_path: str,
        sheets: Dict[str, Dict[str, Any]]
    ) -> Dict[str, Any]:
        """
        创建 Excel 文件
        sheets: {
            'Sheet1': {
                'columns': ['A', 'B', 'C'],
                'data': [{'A': 1, 'B': 2, 'C': 3}, ...]
            }
        }
        """
        try:
            import pandas as pd
        except ImportError:
            raise ImportError("请安装 pandas: pip install pandas openpyxl")

        with pd.ExcelWriter(file_path, engine='openpyxl') as writer:
            for sheet_name, sheet_data in sheets.items():
                columns = sheet_data.get('columns', [])
                data = sheet_data.get('data', [])

                df = pd.DataFrame(data)

                # 确保列顺序
                if columns:
                    existing_cols = [c for c in columns if c in df.columns]
                    df = df[existing_cols]

                df.to_excel(writer, sheet_name=sheet_name, index=False)

        return {
            'file_path': file_path,
            'sheet_count': len(sheets),
            'sheets': list(sheets.keys())
        }

    def merge_documents(
        self,
        file_paths: List[str],
        output_path: str,
        doc_type: str = 'word'
    ) -> Dict[str, Any]:
        """合并多个文档"""
        if doc_type == 'word':
            return self._merge_word_documents(file_paths, output_path)
        elif doc_type == 'pdf':
            return self._merge_pdf_documents(file_paths, output_path)
        else:
            raise ValueError(f"不支持的文档类型: {doc_type}")

    def _merge_word_documents(self, file_paths: List[str], output_path: str) -> Dict[str, Any]:
        """合并 Word 文档"""
        try:
            from docx import Document
            from docx.oxml.ns import qn
            from docx.oxml import OxmlElement
        except ImportError:
            raise ImportError("请安装 python-docx: pip install python-docx")

        merged = Document()

        for i, file_path in enumerate(file_paths):
            if not os.path.exists(file_path):
                raise FileNotFoundError(f"文件不存在: {file_path}")

            doc = Document(file_path)

            # 添加分页符（除第一个文档外）
            if i > 0:
                merged.add_page_break()

            # 复制段落
            for para in doc.paragraphs:
                new_para = merged.add_paragraph()
                new_para.style = para.style
                for run in para.runs:
                    new_run = new_para.add_run(run.text)
                    new_run.bold = run.bold
                    new_run.italic = run.italic
                    new_run.underline = run.underline

            # 复制表格
            for table in doc.tables:
                new_table = merged.add_table(rows=len(table.rows), cols=len(table.columns))
                new_table.style = table.style
                for i, row in enumerate(table.rows):
                    for j, cell in enumerate(row.cells):
                        new_table.cell(i, j).text = cell.text

        merged.save(output_path)

        return {
            'output_path': output_path,
            'merged_count': len(file_paths)
        }

    def _merge_pdf_documents(self, file_paths: List[str], output_path: str) -> Dict[str, Any]:
        """合并 PDF 文档"""
        try:
            from PyPDF2 import PdfMerger
        except ImportError:
            raise ImportError("请安装 PyPDF2: pip install PyPDF2")

        merger = PdfMerger()

        for file_path in file_paths:
            if not os.path.exists(file_path):
                raise FileNotFoundError(f"文件不存在: {file_path}")
            merger.append(file_path)

        merger.write(output_path)
        merger.close()

        return {
            'output_path': output_path,
            'merged_count': len(file_paths)
        }

    def extract_tables_from_pdf(self, file_path: str) -> Dict[str, Any]:
        """从 PDF 中提取表格数据（简单实现）"""
        # 这是一个简化实现，复杂表格可能需要 tabula-py 或 camelot
        pdf_data = self.parse_pdf(file_path)

        tables = []
        for page in pdf_data['pages']:
            lines = page['text'].split('\n')
            # 简单启发式：查找连续的以制表符或多空格分隔的行
            current_table = []
            for line in lines:
                if '\t' in line or '  ' in line:
                    # 可能是表格行
                    cells = [c.strip() for c in line.replace('\t', '  ').split('  ') if c.strip()]
                    if cells:
                        current_table.append(cells)
                elif current_table:
                    if len(current_table) > 1:
                        tables.append({
                            'page': page['page_number'],
                            'data': current_table
                        })
                    current_table = []

            if current_table and len(current_table) > 1:
                tables.append({
                    'page': page['page_number'],
                    'data': current_table
                })

        return {
            'file_path': file_path,
            'table_count': len(tables),
            'tables': tables
        }
