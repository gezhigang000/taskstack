/**
 * 导出服务 - 处理表格和文档的导出功能
 * 支持导出为 PDF、Word、图片等格式
 */

import * as fs from 'fs/promises'
import PDFDocument from 'pdfkit'
import { Document, Packer, Paragraph, Table, TableRow, TableCell, WidthType, TextRun } from 'docx'
import type { Spreadsheet } from './spreadsheet-service'

export class ExportService {
  /**
   * 导出表格为 PDF
   */
  async exportSpreadsheetToPDF(spreadsheet: Spreadsheet, filePath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({
          margin: 50,
          size: 'A4',
          layout: 'landscape' // 横向布局更适合表格
        })

        fs.open(filePath, 'w').then(handle => {
          const writeStream = handle.createWriteStream()
          doc.pipe(writeStream)

          // 标题
          doc.fontSize(16).font('Helvetica-Bold')
            .text(spreadsheet.metadata?.name || '电子表格', {
              align: 'center'
            })
          doc.moveDown()

          // 表格设置
          const tableTop = 120
          const rowHeight = 25
          const cellPadding = 5

          // 计算列宽 (根据可用宽度平均分配)
          const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right
          const colCount = spreadsheet.columns.length
          const colWidth = Math.min(pageWidth / colCount, 150)

          // 绘制表头
          doc.fontSize(10).font('Helvetica-Bold')
          let x = doc.page.margins.left

          spreadsheet.columns.forEach((col: any, i: number) => {
            const colX = x + i * colWidth

            // 表头背景
            doc.rect(colX, tableTop, colWidth, rowHeight)
              .fillAndStroke('#e5e7eb', '#9ca3af')

            // 表头文字
            doc.fillColor('#000000')
              .text(col.name, colX + cellPadding, tableTop + cellPadding, {
                width: colWidth - 2 * cellPadding,
                height: rowHeight - 2 * cellPadding,
                align: 'left',
                ellipsis: true
              })
          })

          // 绘制数据行
          doc.fontSize(9).font('Helvetica')

          spreadsheet.rows.forEach((row: any, rowIndex: number) => {
            const y = tableTop + rowHeight * (rowIndex + 1)

            // 检查是否需要新页面
            if (y > doc.page.height - doc.page.margins.bottom) {
              doc.addPage({ layout: 'landscape' })
            }

            spreadsheet.columns.forEach((col: any, colIndex: number) => {
              const colX = x + colIndex * colWidth
              const value = row[col.key]
              const displayValue = value !== null && value !== undefined ? String(value) : ''

              // 单元格边框
              doc.rect(colX, y, colWidth, rowHeight).stroke('#d1d5db')

              // 单元格文字
              doc.fillColor('#000000')
                .text(displayValue, colX + cellPadding, y + cellPadding, {
                  width: colWidth - 2 * cellPadding,
                  height: rowHeight - 2 * cellPadding,
                  align: 'left',
                  ellipsis: true
                })
            })
          })

          // 完成文档
          doc.end()

          writeStream.on('finish', () => {
            handle.close().then(() => resolve())
          })

          writeStream.on('error', reject)
        }).catch(reject)

      } catch (error) {
        reject(error)
      }
    })
  }

  /**
   * 导出文档为 PDF
   */
  async exportDocumentToPDF(content: string, filePath: string, title?: string): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({ margin: 50 })

        fs.open(filePath, 'w').then(handle => {
          const writeStream = handle.createWriteStream()
          doc.pipe(writeStream)

          // 标题
          if (title) {
            doc.fontSize(18).font('Helvetica-Bold')
              .text(title, { align: 'center' })
            doc.moveDown(2)
          }

          // 内容 (支持换行)
          doc.fontSize(12).font('Helvetica')
            .text(content, {
              align: 'left',
              lineGap: 5
            })

          doc.end()

          writeStream.on('finish', () => {
            handle.close().then(() => resolve())
          })

          writeStream.on('error', reject)
        }).catch(reject)

      } catch (error) {
        reject(error)
      }
    })
  }

  /**
   * 导出表格为 Word
   */
  async exportSpreadsheetToWord(spreadsheet: Spreadsheet, filePath: string): Promise<void> {
    try {
      // 创建表格行
      const tableRows = [
        // 表头行
        new TableRow({
          tableHeader: true,
          children: spreadsheet.columns.map((col: any) =>
            new TableCell({
              children: [new Paragraph({
                children: [
                  new TextRun({ text: col.name, bold: true })
                ]
              })],
              width: {
                size: 2000,
                type: WidthType.DXA
              }
            })
          )
        }),

        // 数据行
        ...spreadsheet.rows.map((row: any) =>
          new TableRow({
            children: spreadsheet.columns.map((col: any) => {
              const value = row[col.key]
              const displayValue = value !== null && value !== undefined ? String(value) : ''

              return new TableCell({
                children: [new Paragraph(displayValue)],
                width: {
                  size: 2000,
                  type: WidthType.DXA
                }
              })
            })
          })
        )
      ]

      const table = new Table({
        rows: tableRows,
        width: {
          size: 100,
          type: WidthType.PERCENTAGE
        }
      })

      // 创建文档
      const doc = new Document({
        sections: [{
          children: [
            new Paragraph({
              text: spreadsheet.metadata?.name || '电子表格',
              heading: 'Heading1'
            }),
            table
          ]
        }]
      })

      // 生成并保存
      const buffer = await Packer.toBuffer(doc)
      await fs.writeFile(filePath, buffer)

    } catch (error) {
      throw new Error(`导出 Word 失败: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /**
   * 导出文档为 Word
   */
  async exportDocumentToWord(content: string, filePath: string, title?: string): Promise<void> {
    try {
      // 将内容按行分割并转换为段落
      const lines = content.split('\n')
      const paragraphs = lines.map(line =>
        new Paragraph({
          text: line || ' ', // 空行也需要占位
          spacing: {
            after: 200
          }
        })
      )

      // 添加标题
      if (title) {
        paragraphs.unshift(
          new Paragraph({
            text: title,
            heading: 'Heading1',
            spacing: {
              after: 400
            }
          })
        )
      }

      // 创建文档
      const doc = new Document({
        sections: [{
          children: paragraphs
        }]
      })

      // 生成并保存
      const buffer = await Packer.toBuffer(doc)
      await fs.writeFile(filePath, buffer)

    } catch (error) {
      throw new Error(`导出 Word 失败: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /**
   * 保存 base64 图片数据到文件
   */
  async saveImageFromDataURL(dataUrl: string, filePath: string): Promise<void> {
    try {
      // 提取 base64 数据
      const base64Data = dataUrl.replace(/^data:image\/\w+;base64,/, '')
      const buffer = Buffer.from(base64Data, 'base64')

      await fs.writeFile(filePath, buffer)
    } catch (error) {
      throw new Error(`保存图片失败: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
}
