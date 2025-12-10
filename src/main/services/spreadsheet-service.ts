import fs from 'fs/promises'
import * as XLSX from 'xlsx'
import {
  FormulaEngine,
  FormulaContext,
  DataFormatter,
  FormatOptions,
  DataFormat,
  CellValue,
} from './formula-engine'

export interface ColumnFormat {
  type: DataFormat
  decimals?: number
  currencySymbol?: string
  dateFormat?: string
  thousandSeparator?: boolean
}

export interface SpreadsheetColumn {
  key: string
  name: string
  type?: 'text' | 'number' | 'date' | 'formula'
  width?: number
  format?: ColumnFormat // 列格式设置
}

export interface SpreadsheetRow {
  [key: string]: any
}

// 合并单元格信息
export interface MergedCell {
  startRow: number
  startCol: number
  endRow: number
  endCol: number
}

export interface Spreadsheet {
  id?: string // 表格ID（内部使用）
  columns: SpreadsheetColumn[]
  rows: SpreadsheetRow[]
  mergeFirstColumn?: boolean // 是否合并第一列相同值的单元格
  mergedCells?: MergedCell[] // 合并的单元格列表
  frozenRows?: number // 冻结的行数
  frozenCols?: number // 冻结的列数
  metadata?: {
    name?: string
    description?: string
    createdAt?: Date
    updatedAt?: Date
  }
}

// 跨表格引用的表格获取器（使用表格名称查找）
export type TableGetter = (tableName: string) => Spreadsheet | null

/**
 * 电子表格服务
 * 支持创建、编辑、导入导出电子表格
 */
export class SpreadsheetService {
  /**
   * 创建新的电子表格
   */
  createSpreadsheet(
    columns: SpreadsheetColumn[],
    name?: string
  ): Spreadsheet {
    return {
      columns,
      rows: [],
      metadata: {
        name,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    }
  }

  /**
   * 添加列
   */
  addColumn(
    spreadsheet: Spreadsheet,
    column: SpreadsheetColumn,
    position?: number
  ): Spreadsheet {
    const columns = [...spreadsheet.columns]

    if (position !== undefined && position >= 0 && position < columns.length) {
      columns.splice(position, 0, column)
    } else {
      columns.push(column)
    }

    return {
      ...spreadsheet,
      columns,
      metadata: {
        ...spreadsheet.metadata,
        updatedAt: new Date(),
      },
    }
  }

  /**
   * 删除列
   */
  removeColumn(spreadsheet: Spreadsheet, columnKey: string): Spreadsheet {
    const columns = spreadsheet.columns.filter(c => c.key !== columnKey)
    const rows = spreadsheet.rows.map(row => {
      const newRow = { ...row }
      delete newRow[columnKey]
      return newRow
    })

    return {
      ...spreadsheet,
      columns,
      rows,
      metadata: {
        ...spreadsheet.metadata,
        updatedAt: new Date(),
      },
    }
  }

  /**
   * 重命名列
   */
  renameColumn(
    spreadsheet: Spreadsheet,
    columnKey: string,
    newName: string
  ): Spreadsheet {
    const columns = spreadsheet.columns.map(c =>
      c.key === columnKey ? { ...c, name: newName } : c
    )

    return {
      ...spreadsheet,
      columns,
      metadata: {
        ...spreadsheet.metadata,
        updatedAt: new Date(),
      },
    }
  }

  /**
   * 添加行
   */
  addRow(spreadsheet: Spreadsheet, row: SpreadsheetRow): Spreadsheet {
    return {
      ...spreadsheet,
      rows: [...spreadsheet.rows, row],
      metadata: {
        ...spreadsheet.metadata,
        updatedAt: new Date(),
      },
    }
  }

  /**
   * 批量添加行
   */
  addRows(spreadsheet: Spreadsheet, rows: SpreadsheetRow[]): Spreadsheet {
    return {
      ...spreadsheet,
      rows: [...spreadsheet.rows, ...rows],
      metadata: {
        ...spreadsheet.metadata,
        updatedAt: new Date(),
      },
    }
  }

  /**
   * 更新行
   */
  updateRow(
    spreadsheet: Spreadsheet,
    rowIndex: number,
    updates: Partial<SpreadsheetRow>
  ): Spreadsheet {
    const rows = [...spreadsheet.rows]
    if (rowIndex >= 0 && rowIndex < rows.length) {
      rows[rowIndex] = { ...rows[rowIndex], ...updates }
    }

    return {
      ...spreadsheet,
      rows,
      metadata: {
        ...spreadsheet.metadata,
        updatedAt: new Date(),
      },
    }
  }

  /**
   * 删除行
   */
  removeRow(spreadsheet: Spreadsheet, rowIndex: number): Spreadsheet {
    const rows = spreadsheet.rows.filter((_, i) => i !== rowIndex)

    return {
      ...spreadsheet,
      rows,
      metadata: {
        ...spreadsheet.metadata,
        updatedAt: new Date(),
      },
    }
  }

  /**
   * 批量更新单元格
   */
  updateCells(
    spreadsheet: Spreadsheet,
    updates: { row: number; column: string; value: any }[]
  ): Spreadsheet {
    const rows = [...spreadsheet.rows]

    for (const update of updates) {
      if (update.row >= 0 && update.row < rows.length) {
        rows[update.row] = {
          ...rows[update.row],
          [update.column]: update.value,
        }
      }
    }

    return {
      ...spreadsheet,
      rows,
      metadata: {
        ...spreadsheet.metadata,
        updatedAt: new Date(),
      },
    }
  }

  /**
   * 从 Excel 文件导入
   */
  async importFromExcel(
    filePath: string,
    sheetName?: string
  ): Promise<Spreadsheet> {
    const buffer = await fs.readFile(filePath)
    // 重要：必须指定这些选项才能读取公式
    const workbook = XLSX.read(buffer, {
      type: 'buffer',
      cellFormula: true,
      cellNF: true,
      cellStyles: true,
      sheetStubs: true
    })

    const targetSheet = sheetName || workbook.SheetNames[0]
    const sheet = workbook.Sheets[targetSheet]

    if (!sheet) {
      throw new Error(`工作表 "${targetSheet}" 不存在`)
    }

    const jsonData = XLSX.utils.sheet_to_json(sheet, { header: 1 }) as any[][]

    if (jsonData.length === 0) {
      return this.createSpreadsheet([], targetSheet)
    }

    // 第一行作为列头
    const headers = jsonData[0] || []
    const columns: SpreadsheetColumn[] = headers.map((h, i) => ({
      key: `col_${i}`,
      name: String(h || `列${i + 1}`),
      type: 'text' as const,
    }))

    // 将Excel列名转换为列索引的映射（A->0, B->1, ...）
    const excelColToIndex = (col: string): number => {
      let index = 0
      for (let i = 0; i < col.length; i++) {
        index = index * 26 + (col.charCodeAt(i) - 64)
      }
      return index - 1
    }

    // 将Excel公式转换为内部格式（将单元格引用转换为列key）
    const convertExcelFormulaToInternal = (formula: string): string => {
      if (!formula || !formula.startsWith('=')) {
        return formula
      }

      let result = formula
      // 匹配Excel单元格引用（如 A2, B3, $A$2）
      const cellRefRegex = /\$?([A-Z]+)\$?(\d+)/g
      result = result.replace(cellRefRegex, (match, col, row) => {
        const colIndex = excelColToIndex(col)
        const refRowIndex = parseInt(row) - 2 // -2 因为有表头且Excel从1开始
        if (colIndex >= 0 && colIndex < columns.length) {
          return `${columns[colIndex].key}:${refRowIndex}`
        }
        return match
      })

      return result
    }

    // 读取数据行，包括公式
    const rows: SpreadsheetRow[] = []
    let formulaCount = 0
    for (let rowIndex = 1; rowIndex < jsonData.length; rowIndex++) {
      const rowData: SpreadsheetRow = {}
      columns.forEach((col, colIndex) => {
        const cellAddress = XLSX.utils.encode_cell({ r: rowIndex, c: colIndex })
        const cell = sheet[cellAddress]

        if (cell) {
          console.log(`[Spreadsheet] 📖 读取单元格 ${cellAddress}:`, JSON.stringify(cell))
          // 优先使用公式，如果单元格包含公式
          if (cell.f) {
            const internalFormula = convertExcelFormulaToInternal('=' + cell.f)
            rowData[col.key] = internalFormula
            formulaCount++
            console.log(`[Spreadsheet] ✅ 读取公式: ${cellAddress} = ${cell.f} -> ${internalFormula}`)
          } else {
            // 否则使用值
            rowData[col.key] = cell.v !== undefined ? cell.v : ''
            console.log(`[Spreadsheet] ❌ 无公式: ${cellAddress}, value =`, cell.v)
          }
        } else {
          rowData[col.key] = ''
        }
      })
      rows.push(rowData)
    }

    console.log(`[Spreadsheet] 从Excel导入完成: ${targetSheet}, 共 ${rows.length} 行, ${formulaCount} 个公式`)


    return {
      columns,
      rows,
      metadata: {
        name: targetSheet,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    }
  }

  /**
   * 导出为 Excel 文件
   */
  async exportToExcel(
    spreadsheet: Spreadsheet,
    filePath: string
  ): Promise<void> {
    const workbook = XLSX.utils.book_new()

    // 创建列名到列索引的映射（A, B, C...）
    const colKeyToIndex = new Map<string, number>()
    spreadsheet.columns.forEach((col, index) => {
      colKeyToIndex.set(col.key, index)
    })

    // 将列索引转换为Excel列名（0->A, 1->B, ..., 25->Z, 26->AA）
    const getExcelColumnName = (index: number): string => {
      let name = ''
      while (index >= 0) {
        name = String.fromCharCode(65 + (index % 26)) + name
        index = Math.floor(index / 26) - 1
      }
      return name
    }

    // 将公式中的列名:行号转换为Excel单元格引用
    const convertFormulaToExcel = (formula: string): string => {
      if (!formula || !formula.startsWith('=')) {
        return formula
      }

      let result = formula
      // 匹配 列名:行号 格式 (如 actual_sales:0, collection_rate:1)
      spreadsheet.columns.forEach((col) => {
        const colIndex = colKeyToIndex.get(col.key)
        if (colIndex !== undefined) {
          const excelCol = getExcelColumnName(colIndex)
          // 匹配 列名:数字 的格式
          const regex = new RegExp(`\\b${col.key}:(\\d+)\\b`, 'g')
          result = result.replace(regex, (_match, refRowIndex) => {
            const excelRow = parseInt(refRowIndex) + 2 // +2 因为有表头且Excel从1开始
            return `${excelCol}${excelRow}`
          })
        }
      })

      return result
    }

    // 构建数据数组
    const headers = spreadsheet.columns.map(c => c.name)
    const data = [headers]

    for (let rowIndex = 0; rowIndex < spreadsheet.rows.length; rowIndex++) {
      const row = spreadsheet.rows[rowIndex]
      const rowData = spreadsheet.columns.map(c => {
        const value = row[c.key]
        // 对于公式，在数据数组中先放空字符串，稍后通过 cell.f 设置
        if (typeof value === 'string' && value.startsWith('=')) {
          return ''
        }
        return value ?? ''
      })
      data.push(rowData)
    }

    const sheet = XLSX.utils.aoa_to_sheet(data)

    // 设置单元格类型为公式
    let savedFormulaCount = 0
    for (let rowIndex = 0; rowIndex < spreadsheet.rows.length; rowIndex++) {
      const row = spreadsheet.rows[rowIndex]
      spreadsheet.columns.forEach((col, colIndex) => {
        const value = row[col.key]
        if (typeof value === 'string' && value.startsWith('=')) {
          const cellAddress = XLSX.utils.encode_cell({ r: rowIndex + 1, c: colIndex })
          const cell = sheet[cellAddress]
          if (cell) {
            // 设置为公式类型
            const excelFormula = convertFormulaToExcel(value).substring(1) // 移除开头的=
            console.log(`[Spreadsheet] 💾 保存公式前 ${cellAddress}:`, JSON.stringify(cell))
            cell.f = excelFormula
            delete cell.v // 删除值，让Excel计算
            delete cell.w // 删除格式化值
            savedFormulaCount++
            console.log(`[Spreadsheet] 💾 保存公式后 ${cellAddress}:`, JSON.stringify(cell))
            console.log(`[Spreadsheet] 保存公式: ${cellAddress} = ${value} -> ${excelFormula}`)
          }
        }
      })
    }
    console.log(`[Spreadsheet] 导出到Excel完成: ${filePath}, 共保存 ${savedFormulaCount} 个公式`)

    // 设置列宽
    const colWidths = spreadsheet.columns.map(c => ({
      wch: c.width || Math.max(c.name.length, 10),
    }))
    sheet['!cols'] = colWidths

    XLSX.utils.book_append_sheet(
      workbook,
      sheet,
      spreadsheet.metadata?.name || 'Sheet1'
    )

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })
    await fs.writeFile(filePath, buffer)
  }

  /**
   * 读取已保存的电子表格
   */
  async loadSpreadsheet(filePath: string): Promise<Spreadsheet> {
    return this.importFromExcel(filePath)
  }

  /**
   * 保存电子表格
   */
  async saveSpreadsheet(
    spreadsheet: Spreadsheet,
    filePath: string
  ): Promise<void> {
    await this.exportToExcel(spreadsheet, filePath)
  }

  /**
   * 获取表格预览（用于 AI 分析）
   */
  getPreview(spreadsheet: Spreadsheet, maxRows: number = 10): string {
    const lines: string[] = []

    // 列信息
    lines.push(`列: ${spreadsheet.columns.map(c => c.name).join(', ')}`)
    lines.push(`总行数: ${spreadsheet.rows.length}`)
    lines.push('')

    // 表头
    lines.push(spreadsheet.columns.map(c => c.name).join('\t'))
    lines.push('-'.repeat(50))

    // 数据预览
    const previewRows = spreadsheet.rows.slice(0, maxRows)
    for (const row of previewRows) {
      const values = spreadsheet.columns.map(c => String(row[c.key] ?? ''))
      lines.push(values.join('\t'))
    }

    if (spreadsheet.rows.length > maxRows) {
      lines.push(`... 还有 ${spreadsheet.rows.length - maxRows} 行`)
    }

    return lines.join('\n')
  }

  /**
   * 根据条件筛选行
   */
  filterRows(
    spreadsheet: Spreadsheet,
    predicate: (row: SpreadsheetRow) => boolean
  ): SpreadsheetRow[] {
    return spreadsheet.rows.filter(predicate)
  }

  /**
   * 排序
   */
  sortRows(
    spreadsheet: Spreadsheet,
    columnKey: string,
    ascending: boolean = true
  ): Spreadsheet {
    const rows = [...spreadsheet.rows].sort((a, b) => {
      const aVal = a[columnKey]
      const bVal = b[columnKey]

      if (aVal === bVal) return 0
      if (aVal === undefined || aVal === null) return 1
      if (bVal === undefined || bVal === null) return -1

      const comparison = aVal < bVal ? -1 : 1
      return ascending ? comparison : -comparison
    })

    return { ...spreadsheet, rows }
  }

  /**
   * 计算列统计
   */
  getColumnStats(
    spreadsheet: Spreadsheet,
    columnKey: string
  ): {
    count: number
    sum?: number
    avg?: number
    min?: number
    max?: number
    unique: number
  } {
    const values = spreadsheet.rows
      .map(r => r[columnKey])
      .filter(v => v !== undefined && v !== null)

    const numericValues = values
      .map(v => parseFloat(v))
      .filter(v => !isNaN(v))

    const uniqueValues = new Set(values.map(v => String(v)))

    const result: any = {
      count: values.length,
      unique: uniqueValues.size,
    }

    if (numericValues.length > 0) {
      result.sum = numericValues.reduce((a, b) => a + b, 0)
      result.avg = result.sum / numericValues.length
      result.min = Math.min(...numericValues)
      result.max = Math.max(...numericValues)
    }

    return result
  }

  // ============ 公式引擎相关方法 ============

  /**
   * 创建公式计算上下文
   */
  createFormulaContext(
    spreadsheet: Spreadsheet,
    tableGetter?: TableGetter
  ): FormulaContext {
    return {
      getCell: (column: string, row: number): CellValue => {
        if (row < 0 || row >= spreadsheet.rows.length) return null
        const value = spreadsheet.rows[row]?.[column]
        // 如果是公式，递归计算
        if (FormulaEngine.isFormula(value)) {
          const result = this.evaluateCell(spreadsheet, row, column, tableGetter)
          return result.value
        }
        return value
      },

      getColumnValues: (column: string): CellValue[] => {
        return spreadsheet.rows.map((row, idx) => {
          const value = row[column]
          if (FormulaEngine.isFormula(value)) {
            const result = this.evaluateCell(spreadsheet, idx, column, tableGetter)
            return result.value
          }
          return value
        })
      },

      getRangeValues: (
        startCol: string,
        startRow: number,
        _endCol: string, // 简化实现：只支持同一列的范围
        endRow: number
      ): CellValue[][] => {
        const values: CellValue[][] = []
        for (let r = startRow; r <= endRow; r++) {
          const rowValues: CellValue[] = []
          const value = spreadsheet.rows[r]?.[startCol]
          if (FormulaEngine.isFormula(value)) {
            const result = this.evaluateCell(spreadsheet, r, startCol, tableGetter)
            rowValues.push(result.value)
          } else {
            rowValues.push(value)
          }
          values.push(rowValues)
        }
        return values
      },

      getCrossTableCell: tableGetter
        ? (tableId: string, column: string, row: number): CellValue => {
            const table = tableGetter(tableId)
            if (!table) return null
            if (row < 0 || row >= table.rows.length) return null
            const value = table.rows[row]?.[column]
            if (FormulaEngine.isFormula(value)) {
              const result = this.evaluateCell(table, row, column, tableGetter)
              return result.value
            }
            return value
          }
        : undefined,

      getCrossTableColumnValues: tableGetter
        ? (tableId: string, column: string): CellValue[] => {
            const table = tableGetter(tableId)
            if (!table) return []
            return table.rows.map((row, idx) => {
              const value = row[column]
              if (FormulaEngine.isFormula(value)) {
                const result = this.evaluateCell(table, idx, column, tableGetter)
                return result.value
              }
              return value
            })
          }
        : undefined,
    }
  }

  /**
   * 计算单个单元格的公式
   */
  evaluateCell(
    spreadsheet: Spreadsheet,
    rowIndex: number,
    columnKey: string,
    tableGetter?: TableGetter
  ): { value: CellValue; error?: string; formula?: string } {
    const rawValue = spreadsheet.rows[rowIndex]?.[columnKey]

    if (!FormulaEngine.isFormula(rawValue)) {
      return { value: rawValue }
    }

    const context = this.createFormulaContext(spreadsheet, tableGetter)
    return FormulaEngine.evaluate(rawValue, context)
  }

  /**
   * 计算整个表格的所有公式
   */
  evaluateAllFormulas(
    spreadsheet: Spreadsheet,
    tableGetter?: TableGetter
  ): {
    values: Record<string, Record<string, CellValue>>
    errors: Record<string, Record<string, string>>
  } {
    const values: Record<string, Record<string, CellValue>> = {}
    const errors: Record<string, Record<string, string>> = {}

    spreadsheet.rows.forEach((row, rowIndex) => {
      const rowKey = String(rowIndex)
      values[rowKey] = {}
      errors[rowKey] = {}

      spreadsheet.columns.forEach(col => {
        const rawValue = row[col.key]
        if (FormulaEngine.isFormula(rawValue)) {
          const result = this.evaluateCell(spreadsheet, rowIndex, col.key, tableGetter)
          values[rowKey][col.key] = result.value
          if (result.error) {
            errors[rowKey][col.key] = result.error
          }
        } else {
          values[rowKey][col.key] = rawValue
        }
      })
    })

    return { values, errors }
  }

  /**
   * 获取带计算结果的表格数据（用于显示）
   */
  getComputedSpreadsheet(
    spreadsheet: Spreadsheet,
    tableGetter?: TableGetter
  ): {
    columns: SpreadsheetColumn[]
    rows: SpreadsheetRow[]
    formulas: Record<string, Record<string, string>>
    errors: Record<string, Record<string, string>>
  } {
    const formulas: Record<string, Record<string, string>> = {}
    const errors: Record<string, Record<string, string>> = {}
    const computedRows: SpreadsheetRow[] = []

    spreadsheet.rows.forEach((row, rowIndex) => {
      const rowKey = String(rowIndex)
      formulas[rowKey] = {}
      errors[rowKey] = {}
      const computedRow: SpreadsheetRow = {}

      spreadsheet.columns.forEach(col => {
        const rawValue = row[col.key]

        if (FormulaEngine.isFormula(rawValue)) {
          formulas[rowKey][col.key] = rawValue
          const result = this.evaluateCell(spreadsheet, rowIndex, col.key, tableGetter)
          computedRow[col.key] = result.value
          if (result.error) {
            errors[rowKey][col.key] = result.error
          }
        } else {
          computedRow[col.key] = rawValue
        }
      })

      computedRows.push(computedRow)
    })

    return {
      columns: spreadsheet.columns,
      rows: computedRows,
      formulas,
      errors,
    }
  }

  // ============ 格式化相关方法 ============

  /**
   * 设置列格式
   */
  setColumnFormat(
    spreadsheet: Spreadsheet,
    columnKey: string,
    format: ColumnFormat
  ): Spreadsheet {
    const columns = spreadsheet.columns.map(col =>
      col.key === columnKey ? { ...col, format } : col
    )

    return {
      ...spreadsheet,
      columns,
      metadata: {
        ...spreadsheet.metadata,
        updatedAt: new Date(),
      },
    }
  }

  /**
   * 格式化单元格值为显示字符串
   */
  formatCellValue(
    value: CellValue,
    column: SpreadsheetColumn
  ): string {
    if (value === null || value === undefined) return ''

    const format = column.format
    if (!format) {
      // 默认格式化
      if (typeof value === 'number') {
        return value.toLocaleString()
      }
      return String(value)
    }

    const options: FormatOptions = {
      format: format.type,
      decimals: format.decimals,
      currencySymbol: format.currencySymbol,
      dateFormat: format.dateFormat,
      thousandSeparator: format.thousandSeparator,
    }

    return DataFormatter.format(value, options)
  }

  /**
   * 获取格式化后的表格数据（用于显示）
   */
  getFormattedSpreadsheet(
    spreadsheet: Spreadsheet,
    tableGetter?: TableGetter
  ): {
    columns: SpreadsheetColumn[]
    rows: Array<Record<string, { raw: CellValue; formatted: string; isFormula: boolean; error?: string }>>
  } {
    const { rows: computedRows, formulas, errors } = this.getComputedSpreadsheet(
      spreadsheet,
      tableGetter
    )

    const formattedRows = computedRows.map((row, rowIndex) => {
      const rowKey = String(rowIndex)
      const formattedRow: Record<string, { raw: CellValue; formatted: string; isFormula: boolean; error?: string }> = {}

      spreadsheet.columns.forEach(col => {
        const rawValue = row[col.key]
        const isFormula = !!formulas[rowKey]?.[col.key]
        const error = errors[rowKey]?.[col.key]

        formattedRow[col.key] = {
          raw: rawValue,
          formatted: error ? `#ERROR: ${error}` : this.formatCellValue(rawValue, col),
          isFormula,
          error,
        }
      })

      return formattedRow
    })

    return {
      columns: spreadsheet.columns,
      rows: formattedRows,
    }
  }

  /**
   * 检查公式是否有效
   */
  validateFormula(
    formula: string,
    spreadsheet: Spreadsheet
  ): { valid: boolean; error?: string } {
    if (!FormulaEngine.isFormula(formula)) {
      return { valid: true }
    }

    try {
      const context = this.createFormulaContext(spreadsheet)
      const result = FormulaEngine.evaluate(formula, context)
      if (result.error) {
        return { valid: false, error: result.error }
      }
      return { valid: true }
    } catch (e: any) {
      return { valid: false, error: e.message }
    }
  }

  /**
   * 获取可用的公式函数列表
   */
  getAvailableFunctions(): Array<{
    name: string
    description: string
    syntax: string
    example: string
  }> {
    return [
      { name: 'SUM', description: '求和', syntax: 'SUM(值1, 值2, ...)', example: '=SUM(col1:0-10)' },
      { name: 'AVG', description: '平均值', syntax: 'AVG(值1, 值2, ...)', example: '=AVG(col1:*)' },
      { name: 'COUNT', description: '计数（数字）', syntax: 'COUNT(值1, 值2, ...)', example: '=COUNT(col1:*)' },
      { name: 'COUNTA', description: '计数（非空）', syntax: 'COUNTA(值1, 值2, ...)', example: '=COUNTA(col1:*)' },
      { name: 'MAX', description: '最大值', syntax: 'MAX(值1, 值2, ...)', example: '=MAX(col1:*)' },
      { name: 'MIN', description: '最小值', syntax: 'MIN(值1, 值2, ...)', example: '=MIN(col1:*)' },
      { name: 'ROUND', description: '四舍五入', syntax: 'ROUND(数值, 小数位)', example: '=ROUND(col1:0, 2)' },
      { name: 'IF', description: '条件判断', syntax: 'IF(条件, 真值, 假值)', example: '=IF(col1:0, "是", "否")' },
      { name: 'CONCAT', description: '文本连接', syntax: 'CONCAT(文本1, 文本2, ...)', example: '=CONCAT(col1:0, "-", col2:0)' },
      { name: 'NOW', description: '当前时间', syntax: 'NOW()', example: '=NOW()' },
      { name: 'TODAY', description: '当前日期', syntax: 'TODAY()', example: '=TODAY()' },
      { name: 'YEAR', description: '提取年份', syntax: 'YEAR(日期)', example: '=YEAR(col1:0)' },
      { name: 'MONTH', description: '提取月份', syntax: 'MONTH(日期)', example: '=MONTH(col1:0)' },
      { name: 'DAY', description: '提取日期', syntax: 'DAY(日期)', example: '=DAY(col1:0)' },
      { name: 'ABS', description: '绝对值', syntax: 'ABS(数值)', example: '=ABS(col1:0)' },
      { name: 'SQRT', description: '平方根', syntax: 'SQRT(数值)', example: '=SQRT(col1:0)' },
      { name: 'POWER', description: '幂运算', syntax: 'POWER(底数, 指数)', example: '=POWER(col1:0, 2)' },
      { name: 'UPPER', description: '转大写', syntax: 'UPPER(文本)', example: '=UPPER(col1:0)' },
      { name: 'LOWER', description: '转小写', syntax: 'LOWER(文本)', example: '=LOWER(col1:0)' },
      { name: 'TRIM', description: '去除空格', syntax: 'TRIM(文本)', example: '=TRIM(col1:0)' },
      { name: 'LEN', description: '文本长度', syntax: 'LEN(文本)', example: '=LEN(col1:0)' },
    ]
  }

  /**
   * 获取可用的格式类型列表
   */
  getAvailableFormats(): Array<{
    type: DataFormat
    name: string
    description: string
    example: string
  }> {
    return [
      { type: 'general', name: '通用', description: '自动格式化', example: '1234.56' },
      { type: 'text', name: '文本', description: '保持原样', example: 'Hello' },
      { type: 'number', name: '数字', description: '带千位分隔符的数字', example: '1,234.56' },
      { type: 'currency', name: '货币', description: '货币格式', example: '¥1,234.56' },
      { type: 'percentage', name: '百分比', description: '百分比格式', example: '12.3%' },
      { type: 'date', name: '日期', description: '日期格式', example: '2024-01-15' },
      { type: 'datetime', name: '日期时间', description: '日期时间格式', example: '2024-01-15 14:30' },
    ]
  }
}
