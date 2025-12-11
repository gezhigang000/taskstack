/**
 * HyperFormula 管理器
 * 负责同步 Spreadsheet 数据和 HyperFormula 实例
 */

import HyperFormula from 'hyperformula'
import type { SpreadsheetColumn, SpreadsheetRow, Spreadsheet } from './spreadsheet-service'

export class HyperFormulaManager {
  private hf: HyperFormula
  private sheetId: number = 0
  private columnKeyToIndex: Map<string, number> = new Map()
  private sheetName: string

  constructor(sheetName: string = 'Sheet1') {
    this.sheetName = sheetName
    this.hf = HyperFormula.buildEmpty({
      licenseKey: 'gpl-v3',
      useArrayArithmetic: false,
      smartRounding: true,
      precisionRounding: 14,
    })

    // 创建工作表
    this.hf.addSheet(this.sheetName)
  }

  /**
   * 从 Spreadsheet 加载数据到 HyperFormula
   */
  loadFromSpreadsheet(spreadsheet: Spreadsheet) {
    // 构建列映射
    this.buildColumnMapping(spreadsheet.columns)

    // 转换数据为 2D 数组
    const data = this.spreadsheetToArray(spreadsheet)

    // 设置到 HyperFormula
    this.hf.setSheetContent(this.sheetId, data)
  }

  /**
   * 从 HyperFormula 导出数据到 Spreadsheet 格式
   */
  exportToSpreadsheet(spreadsheet: Spreadsheet): Spreadsheet {
    const rows: SpreadsheetRow[] = []
    const rowCount = this.hf.getSheetDimensions(this.sheetId).height

    for (let rowIndex = 0; rowIndex < rowCount; rowIndex++) {
      const row: SpreadsheetRow = {}

      spreadsheet.columns.forEach((column, colIndex) => {
        const cellAddress = { sheet: this.sheetId, row: rowIndex, col: colIndex }
        let value = this.hf.getCellValue(cellAddress)

        // 处理错误
        if (value !== null && typeof value === 'object' && 'error' in value) {
          value = `#${value.type}!`
        }

        // 处理公式：保留原始公式字符串
        const formula = this.hf.getCellFormula(cellAddress)
        if (formula) {
          // 转换回原有语法（A1 → 列名:行号）
          row[column.key] = this.convertA1ToColumnSyntax(formula, spreadsheet.columns)
        } else {
          row[column.key] = value === null || value === undefined ? '' : value
        }
      })

      rows.push(row)
    }

    return {
      ...spreadsheet,
      rows,
    }
  }

  /**
   * 添加行
   */
  addRow(row: SpreadsheetRow, columns: SpreadsheetColumn[]) {
    const currentHeight = this.hf.getSheetDimensions(this.sheetId).height

    console.log(`[HyperFormula] 添加行到索引 ${currentHeight}`)

    // 直接按列处理原始数据，避免双重转换
    columns.forEach((col, colIndex) => {
      const value = row[col.key]
      const cellAddress = { sheet: this.sheetId, row: currentHeight, col: colIndex }

      if (this.isFormula(value)) {
        // 转换公式语法：列名:行号 → A1
        const a1Formula = this.convertColumnSyntaxToA1(value, columns)
        const a1Col = this.numToCol(colIndex)
        console.log(`[HyperFormula] 设置公式 ${a1Col}${currentHeight + 1}: ${value} → ${a1Formula}`)
        this.hf.setCellContents(cellAddress, [[a1Formula]])
      } else {
        const cellValue = value === undefined || value === null ? '' : value
        const a1Col = this.numToCol(colIndex)
        if (cellValue !== '') {
          console.log(`[HyperFormula] 设置值 ${a1Col}${currentHeight + 1} = ${cellValue}`)
        }
        this.hf.setCellContents(cellAddress, [[cellValue]])
      }
    })
  }

  /**
   * 批量添加行
   */
  addRows(rows: SpreadsheetRow[], columns: SpreadsheetColumn[]) {
    rows.forEach(row => this.addRow(row, columns))
  }

  /**
   * 更新单元格
   */
  updateCell(rowIndex: number, columnKey: string, value: any, columns: SpreadsheetColumn[]) {
    const colIndex = this.columnKeyToIndex.get(columnKey)
    if (colIndex === undefined) return

    const cellAddress = { sheet: this.sheetId, row: rowIndex, col: colIndex }

    if (this.isFormula(value)) {
      const a1Formula = this.convertColumnSyntaxToA1(value, columns)
      this.hf.setCellContents(cellAddress, [[a1Formula]])
    } else {
      this.hf.setCellContents(cellAddress, [[value]])
    }
  }

  /**
   * 删除行
   */
  removeRow(rowIndex: number) {
    this.hf.removeRows(this.sheetId, [rowIndex, 1])
  }

  /**
   * 删除多行
   */
  removeRows(rowIndices: number[]) {
    // 从后向前删除，避免索引变化
    const sorted = [...rowIndices].sort((a, b) => b - a)
    sorted.forEach(index => this.removeRow(index))
  }

  /**
   * 添加列
   */
  addColumn(column: SpreadsheetColumn, position?: number) {
    const colIndex = position !== undefined ? position : this.columnKeyToIndex.size
    this.hf.addColumns(this.sheetId, [colIndex, 1])
    this.columnKeyToIndex.set(column.key, colIndex)

    // 重建列映射
    this.rebuildColumnMapping(colIndex)
  }

  /**
   * 删除列
   */
  removeColumn(columnKey: string) {
    const colIndex = this.columnKeyToIndex.get(columnKey)
    if (colIndex === undefined) return

    this.hf.removeColumns(this.sheetId, [colIndex, 1])
    this.columnKeyToIndex.delete(columnKey)

    // 重建列映射
    this.rebuildColumnMapping(colIndex)
  }

  /**
   * 获取计算后的单元格值
   */
  getCellValue(rowIndex: number, columnKey: string): any {
    const colIndex = this.columnKeyToIndex.get(columnKey)
    if (colIndex === undefined) return null

    const cellAddress = { sheet: this.sheetId, row: rowIndex, col: colIndex }
    const value = this.hf.getCellValue(cellAddress)

    if (value !== null && typeof value === 'object' && 'error' in value) {
      return `#${value.type}!`
    }

    return value
  }

  /**
   * 获取单元格公式
   */
  getCellFormula(rowIndex: number, columnKey: string, columns: SpreadsheetColumn[]): string | null {
    const colIndex = this.columnKeyToIndex.get(columnKey)
    if (colIndex === undefined) return null

    const cellAddress = { sheet: this.sheetId, row: rowIndex, col: colIndex }
    const formula = this.hf.getCellFormula(cellAddress)

    if (!formula) return null

    // 转换回原有语法
    return this.convertA1ToColumnSyntax(formula, columns)
  }

  /**
   * 销毁实例
   */
  destroy() {
    this.hf.destroy()
    this.columnKeyToIndex.clear()
  }

  // ============ 私有辅助方法 ============

  /**
   * 构建列映射
   */
  private buildColumnMapping(columns: SpreadsheetColumn[]) {
    this.columnKeyToIndex.clear()
    columns.forEach((col, index) => {
      this.columnKeyToIndex.set(col.key, index)
    })
  }

  /**
   * 重建列映射（在删除/插入列后）
   */
  private rebuildColumnMapping(_changedIndex: number) {
    // 简化实现：假设列的顺序保持一致
    // 实际应该根据具体情况调整
  }

  /**
   * Spreadsheet 转换为 2D 数组
   */
  private spreadsheetToArray(spreadsheet: Spreadsheet): any[][] {
    return spreadsheet.rows.map(row => this.rowToArray(row, spreadsheet.columns))
  }

  /**
   * 行对象转换为数组
   */
  private rowToArray(row: SpreadsheetRow, columns: SpreadsheetColumn[]): any[] {
    return columns.map(col => {
      const value = row[col.key]

      if (this.isFormula(value)) {
        // 转换公式语法
        return this.convertColumnSyntaxToA1(value, columns)
      }

      return value === undefined || value === null ? '' : value
    })
  }

  /**
   * 判断是否为公式
   */
  private isFormula(value: any): boolean {
    return typeof value === 'string' && value.startsWith('=')
  }

  /**
   * 转换公式：列名:行号 → A1 引用
   */
  private convertColumnSyntaxToA1(formula: string, columns: SpreadsheetColumn[]): string {
    if (!formula.startsWith('=')) return formula

    let converted = formula

    // 1. 跨表引用 [表名]列:行 → 'Sheet'!A1
    converted = converted.replace(
      /\[([^\]]+)\]([A-Za-z_]\w*):(\d+)/g,
      (_, tableName, columnKey, row) => {
        const colIndex = this.findColumnIndex(columnKey, columns)
        const a1Col = this.numToCol(colIndex)
        const a1Row = parseInt(row) + 1
        return `'${tableName}'!${a1Col}${a1Row}`
      }
    )

    // 2. 跨表整列 [表名]列:*
    converted = converted.replace(
      /\[([^\]]+)\]([A-Za-z_]\w*):\*/g,
      (_, tableName, columnKey) => {
        const colIndex = this.findColumnIndex(columnKey, columns)
        const a1Col = this.numToCol(colIndex)
        return `'${tableName}'!${a1Col}:${a1Col}`
      }
    )

    // 3. 范围引用 列:开始-结束
    converted = converted.replace(
      /([A-Za-z_]\w*):(\d+)-(\d+)/g,
      (_, columnKey, start, end) => {
        const colIndex = this.findColumnIndex(columnKey, columns)
        const a1Col = this.numToCol(colIndex)
        return `${a1Col}${parseInt(start) + 1}:${a1Col}${parseInt(end) + 1}`
      }
    )

    // 4. 整列引用 列:*
    converted = converted.replace(
      /([A-Za-z_]\w*):\*/g,
      (_, columnKey) => {
        const colIndex = this.findColumnIndex(columnKey, columns)
        const a1Col = this.numToCol(colIndex)
        return `${a1Col}:${a1Col}`
      }
    )

    // 5. 单元格引用 列:行
    converted = converted.replace(
      /([A-Za-z_]\w*):(\d+)/g,
      (_, columnKey, row) => {
        const colIndex = this.findColumnIndex(columnKey, columns)
        const a1Col = this.numToCol(colIndex)
        return `${a1Col}${parseInt(row) + 1}`
      }
    )

    return converted
  }

  /**
   * 转换公式：A1 引用 → 列名:行号
   */
  private convertA1ToColumnSyntax(formula: string, _columns: SpreadsheetColumn[]): string {
    if (!formula.startsWith('=')) return formula

    // 简化实现：保留 A1 引用格式
    // 完整实现需要解析 A1 引用并转换回列名
    // 这里暂时返回原始公式

    return formula
  }

  /**
   * 查找列索引
   */
  private findColumnIndex(columnKey: string, columns: SpreadsheetColumn[]): number {
    const index = this.columnKeyToIndex.get(columnKey)
    if (index !== undefined) return index

    // 备用：从 columns 数组查找
    const colIndex = columns.findIndex(c => c.key === columnKey)
    return colIndex >= 0 ? colIndex : 0
  }

  /**
   * 数字转列字母
   */
  private numToCol(num: number): string {
    let column = ''
    let n = num
    while (true) {
      column = String.fromCharCode(65 + (n % 26)) + column
      n = Math.floor(n / 26)
      if (n === 0) break
      n--
    }
    return column
  }
}
