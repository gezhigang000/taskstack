/**
 * 公式引擎
 * 支持电子表格公式计算，包括基本运算、聚合函数和单元格引用
 */

export type CellValue = string | number | boolean | null | undefined

export interface CellReference {
  column: string // 列键名
  row: number // 行索引（0-based）
}

export interface FormulaContext {
  // 获取当前表格的单元格值
  getCell: (column: string, row: number) => CellValue
  // 获取列的所有值
  getColumnValues: (column: string) => CellValue[]
  // 获取指定范围的值
  getRangeValues: (startCol: string, startRow: number, endCol: string, endRow: number) => CellValue[][]
  // 跨表格引用：获取其他表格的单元格值（使用表格名称）
  getCrossTableCell?: (tableName: string, column: string, row: number) => CellValue
  // 跨表格引用：获取其他表格的列值（使用表格名称）
  getCrossTableColumnValues?: (tableName: string, column: string) => CellValue[]
  // 循环引用检测：当前正在计算的单元格栈
  evaluationStack?: Set<string>
}

export interface FormulaResult {
  value: CellValue
  error?: string
  formula: string
}

/**
 * 公式引擎类
 */
export class FormulaEngine {
  /**
   * 判断是否为公式（以 = 开头）
   */
  static isFormula(value: any): boolean {
    return typeof value === 'string' && value.startsWith('=')
  }

  /**
   * 解析并计算公式
   */
  static evaluate(formula: string, context: FormulaContext): FormulaResult {
    if (!this.isFormula(formula)) {
      return { value: formula, formula }
    }

    const expression = formula.substring(1).trim() // 去掉开头的 =

    try {
      const value = this.evaluateExpression(expression, context)
      return { value, formula }
    } catch (error: any) {
      return { value: null, error: error.message, formula }
    }
  }

  /**
   * 计算表达式
   */
  private static evaluateExpression(expression: string, context: FormulaContext): CellValue {
    // 处理函数调用
    const funcMatch = expression.match(/^([A-Z_]+)\s*\((.*)\)$/i)
    if (funcMatch) {
      const funcName = funcMatch[1].toUpperCase()
      const args = funcMatch[2]
      return this.evaluateFunction(funcName, args, context)
    }

    // 处理跨表格引用 [表格名称]列名:行号
    const crossRefMatch = expression.match(/^\[([^\]]+)\]([A-Za-z_]\w*):(\d+)$/)
    if (crossRefMatch) {
      const tableName = crossRefMatch[1]
      const column = crossRefMatch[2]
      const row = parseInt(crossRefMatch[3], 10)
      if (context.getCrossTableCell) {
        return context.getCrossTableCell(tableName, column, row)
      }
      throw new Error('跨表格引用不可用')
    }

    // 处理单元格引用 列名:行号
    const cellRefMatch = expression.match(/^([A-Za-z_]\w*):(\d+)$/)
    if (cellRefMatch) {
      const column = cellRefMatch[1]
      const row = parseInt(cellRefMatch[2], 10)
      return context.getCell(column, row)
    }

    // 处理简单的数学表达式
    return this.evaluateMathExpression(expression, context)
  }

  /**
   * 计算函数
   */
  private static evaluateFunction(
    funcName: string,
    argsStr: string,
    context: FormulaContext
  ): CellValue {
    // 条件聚合函数需要特殊处理（需要原始参数字符串）
    switch (funcName) {
      case 'SUMIF':
        return this.funcSumIf(argsStr, context)
      case 'COUNTIF':
        return this.funcCountIf(argsStr, context)
      case 'AVERAGEIF':
        return this.funcAverageIf(argsStr, context)
      case 'SUMIFS':
        return this.funcSumIfs(argsStr, context)
      case 'COUNTIFS':
        return this.funcCountIfs(argsStr, context)
      case 'AVERAGEIFS':
        return this.funcAverageIfs(argsStr, context)
      case 'VLOOKUP':
        return this.funcVlookup(argsStr, context)
      case 'HLOOKUP':
        return this.funcHlookup(argsStr, context)
      case 'INDEX':
        return this.funcIndex(argsStr, context)
      case 'MATCH':
        return this.funcMatch(argsStr, context)
      case 'IFERROR':
        return this.funcIferror(argsStr, context)
      case 'IFNA':
        return this.funcIfna(argsStr, context)
    }

    // 解析参数
    const args = this.parseArguments(argsStr, context)

    switch (funcName) {
      case 'SUM':
        return this.funcSum(args)
      case 'AVG':
      case 'AVERAGE':
        return this.funcAvg(args)
      case 'COUNT':
        return this.funcCount(args)
      case 'COUNTA':
        return this.funcCountA(args)
      case 'MAX':
        return this.funcMax(args)
      case 'MIN':
        return this.funcMin(args)
      case 'MEDIAN':
        return this.funcMedian(args)
      case 'STDEV':
      case 'STDEV.S':
        return this.funcStdev(args)
      case 'VAR':
      case 'VAR.S':
        return this.funcVar(args)
      case 'RANK':
        return this.funcRank(argsStr, context)
      case 'PERCENTILE':
        return this.funcPercentile(args)
      case 'ROUND':
        return this.funcRound(args)
      case 'IF':
        return this.funcIf(args)
      case 'CONCAT':
      case 'CONCATENATE':
        return this.funcConcat(args)
      case 'LEN':
        return this.funcLen(args)
      case 'UPPER':
        return this.funcUpper(args)
      case 'LOWER':
        return this.funcLower(args)
      case 'TRIM':
        return this.funcTrim(args)
      case 'NOW':
        return new Date().toISOString()
      case 'TODAY':
        return new Date().toISOString().split('T')[0]
      case 'DATE':
        return this.funcDate(args)
      case 'TIME':
        return this.funcTime(args)
      case 'YEAR':
        return this.funcYear(args)
      case 'MONTH':
        return this.funcMonth(args)
      case 'DAY':
        return this.funcDay(args)
      case 'HOUR':
        return this.funcHour(args)
      case 'MINUTE':
        return this.funcMinute(args)
      case 'SECOND':
        return this.funcSecond(args)
      case 'ABS':
        return this.funcAbs(args)
      case 'SQRT':
        return this.funcSqrt(args)
      case 'POWER':
      case 'POW':
        return this.funcPower(args)
      // 逻辑函数
      case 'AND':
        return this.funcAnd(args)
      case 'OR':
        return this.funcOr(args)
      case 'NOT':
        return this.funcNot(args)
      // 文本函数
      case 'LEFT':
        return this.funcLeft(args)
      case 'RIGHT':
        return this.funcRight(args)
      case 'MID':
        return this.funcMid(args)
      case 'FIND':
        return this.funcFind(args)
      case 'REPLACE':
        return this.funcReplace(args)
      case 'SUBSTITUTE':
        return this.funcSubstitute(args)
      case 'TEXT':
        return this.funcText(args)
      case 'VALUE':
        return this.funcValue(args)
      // 日期计算函数
      case 'DATEDIF':
        return this.funcDateDif(args)
      case 'DATEADD':
        return this.funcDateAdd(args)
      case 'EDATE':
        return this.funcEdate(args)
      case 'EOMONTH':
        return this.funcEomonth(args)
      case 'WEEKDAY':
        return this.funcWeekday(args)
      // 数学函数
      case 'MOD':
        return this.funcMod(args)
      case 'CEILING':
        return this.funcCeiling(args)
      case 'FLOOR':
        return this.funcFloor(args)
      // 信息函数
      case 'ISBLANK':
        return this.funcIsBlank(args)
      case 'ISERROR':
        return this.funcIsError(argsStr, context)
      case 'ISNUMBER':
        return this.funcIsNumber(args)
      case 'ISTEXT':
        return this.funcIsText(args)
      case 'ISLOGICAL':
        return this.funcIsLogical(args)
      default:
        throw new Error(`未知函数: ${funcName}`)
    }
  }

  /**
   * 解析函数参数
   */
  private static parseArguments(argsStr: string, context: FormulaContext): CellValue[] {
    if (!argsStr.trim()) return []

    const values: CellValue[] = []
    const parts = this.splitArguments(argsStr)

    for (const part of parts) {
      const trimmed = part.trim()

      // 范围引用 列名:起始行-结束行
      const rangeMatch = trimmed.match(/^([A-Za-z_]\w*):(\d+)-(\d+)$/)
      if (rangeMatch) {
        const column = rangeMatch[1]
        const startRow = parseInt(rangeMatch[2], 10)
        const endRow = parseInt(rangeMatch[3], 10)
        for (let row = startRow; row <= endRow; row++) {
          values.push(context.getCell(column, row))
        }
        continue
      }

      // 整列引用 列名:*
      const colMatch = trimmed.match(/^([A-Za-z_]\w*):\*$/)
      if (colMatch) {
        const column = colMatch[1]
        values.push(...context.getColumnValues(column))
        continue
      }

      // 跨表格整列引用 [表格名称]列名:*
      const crossColMatch = trimmed.match(/^\[([^\]]+)\]([A-Za-z_]\w*):\*$/)
      if (crossColMatch) {
        const tableName = crossColMatch[1]
        const column = crossColMatch[2]
        if (context.getCrossTableColumnValues) {
          values.push(...context.getCrossTableColumnValues(tableName, column))
        } else {
          throw new Error('跨表格引用不可用')
        }
        continue
      }

      // 跨表格单元格引用 [表格名称]列名:行号
      const crossCellMatch = trimmed.match(/^\[([^\]]+)\]([A-Za-z_]\w*):(\d+)$/)
      if (crossCellMatch) {
        const tableName = crossCellMatch[1]
        const column = crossCellMatch[2]
        const row = parseInt(crossCellMatch[3], 10)
        if (context.getCrossTableCell) {
          values.push(context.getCrossTableCell(tableName, column, row))
        } else {
          throw new Error('跨表格引用不可用')
        }
        continue
      }

      // 单元格引用 列名:行号
      const cellMatch = trimmed.match(/^([A-Za-z_]\w*):(\d+)$/)
      if (cellMatch) {
        const column = cellMatch[1]
        const row = parseInt(cellMatch[2], 10)
        values.push(context.getCell(column, row))
        continue
      }

      // 字符串字面量
      if ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
          (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
        values.push(trimmed.slice(1, -1))
        continue
      }

      // 数字
      const num = parseFloat(trimmed)
      if (!isNaN(num)) {
        values.push(num)
        continue
      }

      // 布尔值
      if (trimmed.toLowerCase() === 'true') {
        values.push(true)
        continue
      }
      if (trimmed.toLowerCase() === 'false') {
        values.push(false)
        continue
      }

      // 其他作为字符串
      values.push(trimmed)
    }

    return values
  }

  /**
   * 分割参数（考虑括号嵌套）
   */
  private static splitArguments(argsStr: string): string[] {
    const args: string[] = []
    let current = ''
    let depth = 0
    let inString = false
    let stringChar = ''

    for (let i = 0; i < argsStr.length; i++) {
      const char = argsStr[i]

      if (!inString) {
        if (char === '"' || char === "'") {
          inString = true
          stringChar = char
        } else if (char === '(') {
          depth++
        } else if (char === ')') {
          depth--
        } else if (char === ',' && depth === 0) {
          args.push(current)
          current = ''
          continue
        }
      } else if (char === stringChar) {
        inString = false
      }

      current += char
    }

    if (current) {
      args.push(current)
    }

    return args
  }

  /**
   * 计算数学表达式
   */
  private static evaluateMathExpression(expression: string, context: FormulaContext): CellValue {
    // 替换单元格引用为值
    let processed = expression.replace(
      /([A-Za-z_]\w*):(\d+)/g,
      (_, col, row) => {
        const value = context.getCell(col, parseInt(row, 10))
        return typeof value === 'number' ? String(value) : '0'
      }
    )

    // 安全地计算数学表达式
    // 只允许数字、运算符和括号
    if (!/^[\d\s+\-*/.()]+$/.test(processed)) {
      throw new Error('无效的表达式')
    }

    try {
      // 使用 Function 来计算（比 eval 稍安全，因为我们已经验证了内容）
      const result = new Function(`return (${processed})`)()
      return typeof result === 'number' && isFinite(result) ? result : null
    } catch {
      throw new Error('表达式计算错误')
    }
  }

  // ============ 聚合函数 ============

  private static toNumbers(values: CellValue[]): number[] {
    return values
      .map(v => {
        if (typeof v === 'number') return v
        if (typeof v === 'string') {
          const n = parseFloat(v)
          return isNaN(n) ? null : n
        }
        return null
      })
      .filter((v): v is number => v !== null)
  }

  private static funcSum(args: CellValue[]): number {
    const nums = this.toNumbers(args)
    return nums.reduce((sum, n) => sum + n, 0)
  }

  private static funcAvg(args: CellValue[]): number | null {
    const nums = this.toNumbers(args)
    if (nums.length === 0) return null
    return nums.reduce((sum, n) => sum + n, 0) / nums.length
  }

  private static funcCount(args: CellValue[]): number {
    return this.toNumbers(args).length
  }

  private static funcCountA(args: CellValue[]): number {
    return args.filter(v => v !== null && v !== undefined && v !== '').length
  }

  private static funcMax(args: CellValue[]): number | null {
    const nums = this.toNumbers(args)
    if (nums.length === 0) return null
    return Math.max(...nums)
  }

  private static funcMin(args: CellValue[]): number | null {
    const nums = this.toNumbers(args)
    if (nums.length === 0) return null
    return Math.min(...nums)
  }

  private static funcMedian(args: CellValue[]): number | null {
    const nums = this.toNumbers(args).sort((a, b) => a - b)
    if (nums.length === 0) return null

    const mid = Math.floor(nums.length / 2)
    if (nums.length % 2 === 0) {
      // 偶数个元素，取中间两个的平均值
      return (nums[mid - 1] + nums[mid]) / 2
    } else {
      // 奇数个元素，取中间值
      return nums[mid]
    }
  }

  private static funcStdev(args: CellValue[]): number | null {
    const nums = this.toNumbers(args)
    if (nums.length < 2) return null

    const avg = nums.reduce((sum, n) => sum + n, 0) / nums.length
    const variance = nums.reduce((sum, n) => sum + Math.pow(n - avg, 2), 0) / (nums.length - 1)
    return Math.sqrt(variance)
  }

  private static funcVar(args: CellValue[]): number | null {
    const nums = this.toNumbers(args)
    if (nums.length < 2) return null

    const avg = nums.reduce((sum, n) => sum + n, 0) / nums.length
    return nums.reduce((sum, n) => sum + Math.pow(n - avg, 2), 0) / (nums.length - 1)
  }

  private static funcRank(argsStr: string, context: FormulaContext): number | null {
    const parts = this.splitArguments(argsStr)
    if (parts.length < 2) throw new Error('RANK 需要至少2个参数')

    // 第一个参数是要排名的值
    const valueArgs = this.parseArguments(parts[0], context)
    const value = this.toNumbers([valueArgs[0]])[0]
    if (value === undefined) return null

    // 第二个参数是范围
    const rangeValues = this.getColumnValuesFromArg(parts[1], context)
    const nums = this.toNumbers(rangeValues)

    // 第三个参数是排序方式（可选）：0或省略=降序，非0=升序
    const order = parts.length >= 3
      ? this.toNumbers(this.parseArguments(parts[2], context))[0] ?? 0
      : 0

    if (order === 0) {
      // 降序排名（默认）：值越大排名越前
      let rank = 1
      for (const num of nums) {
        if (num > value) rank++
      }
      return rank
    } else {
      // 升序排名：值越小排名越前
      let rank = 1
      for (const num of nums) {
        if (num < value) rank++
      }
      return rank
    }
  }

  private static funcPercentile(args: CellValue[]): number | null {
    if (args.length < 2) throw new Error('PERCENTILE 需要2个参数')

    const nums = this.toNumbers(args.slice(0, -1)).sort((a, b) => a - b)
    const k = this.toNumbers([args[args.length - 1]])[0]

    if (nums.length === 0) return null
    if (k === undefined || k < 0 || k > 1) {
      throw new Error('百分位数必须在 0 到 1 之间')
    }

    if (k === 0) return nums[0]
    if (k === 1) return nums[nums.length - 1]

    const index = k * (nums.length - 1)
    const lower = Math.floor(index)
    const upper = Math.ceil(index)
    const weight = index - lower

    return nums[lower] * (1 - weight) + nums[upper] * weight
  }

  // ============ 数学函数 ============

  private static funcRound(args: CellValue[]): number | null {
    const num = this.toNumbers([args[0]])[0]
    const decimals = this.toNumbers([args[1]])[0] ?? 0
    if (num === undefined) return null
    const factor = Math.pow(10, decimals)
    return Math.round(num * factor) / factor
  }

  private static funcAbs(args: CellValue[]): number | null {
    const num = this.toNumbers([args[0]])[0]
    return num !== undefined ? Math.abs(num) : null
  }

  private static funcSqrt(args: CellValue[]): number | null {
    const num = this.toNumbers([args[0]])[0]
    if (num === undefined || num < 0) return null
    return Math.sqrt(num)
  }

  private static funcPower(args: CellValue[]): number | null {
    const base = this.toNumbers([args[0]])[0]
    const exp = this.toNumbers([args[1]])[0]
    if (base === undefined || exp === undefined) return null
    return Math.pow(base, exp)
  }

  // ============ 逻辑函数 ============

  private static funcIf(args: CellValue[]): CellValue {
    const condition = args[0]
    const trueValue = args[1]
    const falseValue = args[2]

    // 判断条件
    let isTrue = false
    if (typeof condition === 'boolean') {
      isTrue = condition
    } else if (typeof condition === 'number') {
      isTrue = condition !== 0
    } else if (typeof condition === 'string') {
      isTrue = condition.toLowerCase() === 'true' || condition !== ''
    }

    return isTrue ? trueValue : falseValue
  }

  // ============ 文本函数 ============

  private static funcConcat(args: CellValue[]): string {
    return args.map(v => String(v ?? '')).join('')
  }

  private static funcLen(args: CellValue[]): number {
    const str = String(args[0] ?? '')
    return str.length
  }

  private static funcUpper(args: CellValue[]): string {
    return String(args[0] ?? '').toUpperCase()
  }

  private static funcLower(args: CellValue[]): string {
    return String(args[0] ?? '').toLowerCase()
  }

  private static funcTrim(args: CellValue[]): string {
    return String(args[0] ?? '').trim()
  }

  // ============ 日期函数 ============

  private static parseDate(value: CellValue): Date | null {
    if (!value) return null
    const date = new Date(String(value))
    return isNaN(date.getTime()) ? null : date
  }

  private static funcYear(args: CellValue[]): number | null {
    const date = this.parseDate(args[0])
    return date ? date.getFullYear() : null
  }

  private static funcMonth(args: CellValue[]): number | null {
    const date = this.parseDate(args[0])
    return date ? date.getMonth() + 1 : null
  }

  private static funcDay(args: CellValue[]): number | null {
    const date = this.parseDate(args[0])
    return date ? date.getDate() : null
  }

  private static funcDate(args: CellValue[]): string {
    if (args.length < 3) throw new Error('DATE 需要3个参数：年、月、日')

    const year = this.toNumbers([args[0]])[0]
    const month = this.toNumbers([args[1]])[0]
    const day = this.toNumbers([args[2]])[0]

    if (year === undefined || month === undefined || day === undefined) {
      throw new Error('#VALUE! 日期参数必须是数字')
    }

    const date = new Date(year, month - 1, day) // 月份从0开始
    if (isNaN(date.getTime())) {
      throw new Error('#VALUE! 无效的日期')
    }

    return date.toISOString().split('T')[0]
  }

  private static funcTime(args: CellValue[]): string {
    if (args.length < 3) throw new Error('TIME 需要3个参数：时、分、秒')

    const hour = this.toNumbers([args[0]])[0] ?? 0
    const minute = this.toNumbers([args[1]])[0] ?? 0
    const second = this.toNumbers([args[2]])[0] ?? 0

    if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
      throw new Error('#VALUE! 时间值超出范围')
    }

    const pad = (n: number) => n.toString().padStart(2, '0')
    return `${pad(hour)}:${pad(minute)}:${pad(second)}`
  }

  private static funcHour(args: CellValue[]): number | null {
    const date = this.parseDate(args[0])
    return date ? date.getHours() : null
  }

  private static funcMinute(args: CellValue[]): number | null {
    const date = this.parseDate(args[0])
    return date ? date.getMinutes() : null
  }

  private static funcSecond(args: CellValue[]): number | null {
    const date = this.parseDate(args[0])
    return date ? date.getSeconds() : null
  }

  // ============ 条件聚合函数 ============

  /**
   * 解析条件表达式
   * 支持: ">10", "<5", ">=3", "<=8", "=text", "<>value", "text*", "*text"
   */
  private static parseCondition(criteria: string): (value: CellValue) => boolean {
    const str = String(criteria).trim()

    // 比较运算符
    if (str.startsWith('>=')) {
      const num = parseFloat(str.slice(2))
      return (v) => typeof v === 'number' ? v >= num : parseFloat(String(v)) >= num
    }
    if (str.startsWith('<=')) {
      const num = parseFloat(str.slice(2))
      return (v) => typeof v === 'number' ? v <= num : parseFloat(String(v)) <= num
    }
    if (str.startsWith('<>')) {
      const cmp = str.slice(2)
      return (v) => String(v) !== cmp
    }
    if (str.startsWith('>')) {
      const num = parseFloat(str.slice(1))
      return (v) => typeof v === 'number' ? v > num : parseFloat(String(v)) > num
    }
    if (str.startsWith('<')) {
      const num = parseFloat(str.slice(1))
      return (v) => typeof v === 'number' ? v < num : parseFloat(String(v)) < num
    }
    if (str.startsWith('=')) {
      const cmp = str.slice(1)
      const numCmp = parseFloat(cmp)
      return (v) => {
        if (!isNaN(numCmp) && typeof v === 'number') return v === numCmp
        return String(v) === cmp
      }
    }

    // 通配符匹配
    if (str.includes('*') || str.includes('?')) {
      const regex = new RegExp('^' + str.replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i')
      return (v) => regex.test(String(v))
    }

    // 精确匹配
    const numVal = parseFloat(str)
    if (!isNaN(numVal)) {
      return (v) => typeof v === 'number' ? v === numVal : parseFloat(String(v)) === numVal
    }
    return (v) => String(v).toLowerCase() === str.toLowerCase()
  }

  /**
   * 获取列的所有值（辅助函数）
   */
  private static getColumnValuesFromArg(arg: string, context: FormulaContext): CellValue[] {
    const trimmed = arg.trim()

    // 整列引用 列名:*
    const colMatch = trimmed.match(/^([A-Za-z_]\w*):\*$/)
    if (colMatch) {
      return context.getColumnValues(colMatch[1])
    }

    // 范围引用 列名:起始行-结束行
    const rangeMatch = trimmed.match(/^([A-Za-z_]\w*):(\d+)-(\d+)$/)
    if (rangeMatch) {
      const column = rangeMatch[1]
      const startRow = parseInt(rangeMatch[2], 10)
      const endRow = parseInt(rangeMatch[3], 10)
      const values: CellValue[] = []
      for (let row = startRow; row <= endRow; row++) {
        values.push(context.getCell(column, row))
      }
      return values
    }

    return []
  }

  /**
   * SUMIF(range, criteria, [sum_range])
   * 对满足条件的单元格求和
   */
  private static funcSumIf(argsStr: string, context: FormulaContext): number {
    const parts = this.splitArguments(argsStr)
    if (parts.length < 2) throw new Error('SUMIF 需要至少2个参数')

    const rangeValues = this.getColumnValuesFromArg(parts[0], context)
    const criteria = parts[1].trim().replace(/^["']|["']$/g, '')
    const sumValues = parts.length >= 3
      ? this.getColumnValuesFromArg(parts[2], context)
      : rangeValues

    const condition = this.parseCondition(criteria)
    let sum = 0

    for (let i = 0; i < rangeValues.length; i++) {
      if (condition(rangeValues[i])) {
        const val = sumValues[i]
        if (typeof val === 'number') {
          sum += val
        } else if (typeof val === 'string') {
          const num = parseFloat(val)
          if (!isNaN(num)) sum += num
        }
      }
    }

    return sum
  }

  /**
   * COUNTIF(range, criteria)
   * 计算满足条件的单元格数量
   */
  private static funcCountIf(argsStr: string, context: FormulaContext): number {
    const parts = this.splitArguments(argsStr)
    if (parts.length < 2) throw new Error('COUNTIF 需要2个参数')

    const rangeValues = this.getColumnValuesFromArg(parts[0], context)
    const criteria = parts[1].trim().replace(/^["']|["']$/g, '')
    const condition = this.parseCondition(criteria)

    return rangeValues.filter(condition).length
  }

  /**
   * AVERAGEIF(range, criteria, [average_range])
   * 对满足条件的单元格求平均值
   */
  private static funcAverageIf(argsStr: string, context: FormulaContext): number | null {
    const parts = this.splitArguments(argsStr)
    if (parts.length < 2) throw new Error('AVERAGEIF 需要至少2个参数')

    const rangeValues = this.getColumnValuesFromArg(parts[0], context)
    const criteria = parts[1].trim().replace(/^["']|["']$/g, '')
    const avgValues = parts.length >= 3
      ? this.getColumnValuesFromArg(parts[2], context)
      : rangeValues

    const condition = this.parseCondition(criteria)
    let sum = 0
    let count = 0

    for (let i = 0; i < rangeValues.length; i++) {
      if (condition(rangeValues[i])) {
        const val = avgValues[i]
        if (typeof val === 'number') {
          sum += val
          count++
        } else if (typeof val === 'string') {
          const num = parseFloat(val)
          if (!isNaN(num)) {
            sum += num
            count++
          }
        }
      }
    }

    return count > 0 ? sum / count : null
  }

  /**
   * SUMIFS(sum_range, criteria_range1, criteria1, [criteria_range2, criteria2, ...])
   * 多条件求和
   */
  private static funcSumIfs(argsStr: string, context: FormulaContext): number {
    const parts = this.splitArguments(argsStr)
    if (parts.length < 3) throw new Error('SUMIFS 需要至少3个参数')
    if ((parts.length - 1) % 2 !== 0) throw new Error('SUMIFS 参数格式错误：criteria_range 和 criteria 必须成对出现')

    // 第一个参数是求和范围
    const sumValues = this.getColumnValuesFromArg(parts[0], context)
    const rowCount = sumValues.length

    // 解析所有条件
    const conditions: Array<(value: CellValue) => boolean> = []
    const criteriaRanges: CellValue[][] = []

    for (let i = 1; i < parts.length; i += 2) {
      const rangeValues = this.getColumnValuesFromArg(parts[i], context)
      const criteria = parts[i + 1].trim().replace(/^["']|["']$/g, '')
      criteriaRanges.push(rangeValues)
      conditions.push(this.parseCondition(criteria))
    }

    // 计算满足所有条件的行的和
    let sum = 0
    for (let row = 0; row < rowCount; row++) {
      let allConditionsMet = true

      // 检查所有条件
      for (let c = 0; c < conditions.length; c++) {
        const rangeValue = criteriaRanges[c][row]
        if (!conditions[c](rangeValue)) {
          allConditionsMet = false
          break
        }
      }

      // 如果所有条件都满足，累加求和范围的值
      if (allConditionsMet) {
        const val = sumValues[row]
        if (typeof val === 'number') {
          sum += val
        } else if (typeof val === 'string') {
          const num = parseFloat(val)
          if (!isNaN(num)) sum += num
        }
      }
    }

    return sum
  }

  /**
   * COUNTIFS(criteria_range1, criteria1, [criteria_range2, criteria2, ...])
   * 多条件计数
   */
  private static funcCountIfs(argsStr: string, context: FormulaContext): number {
    const parts = this.splitArguments(argsStr)
    if (parts.length < 2) throw new Error('COUNTIFS 需要至少2个参数')
    if (parts.length % 2 !== 0) throw new Error('COUNTIFS 参数格式错误：criteria_range 和 criteria 必须成对出现')

    // 解析所有条件
    const conditions: Array<(value: CellValue) => boolean> = []
    const criteriaRanges: CellValue[][] = []

    for (let i = 0; i < parts.length; i += 2) {
      const rangeValues = this.getColumnValuesFromArg(parts[i], context)
      const criteria = parts[i + 1].trim().replace(/^["']|["']$/g, '')
      criteriaRanges.push(rangeValues)
      conditions.push(this.parseCondition(criteria))
    }

    // 确定行数（使用第一个范围的长度）
    const rowCount = criteriaRanges[0]?.length || 0

    // 计算满足所有条件的行数
    let count = 0
    for (let row = 0; row < rowCount; row++) {
      let allConditionsMet = true

      // 检查所有条件
      for (let c = 0; c < conditions.length; c++) {
        const rangeValue = criteriaRanges[c][row]
        if (!conditions[c](rangeValue)) {
          allConditionsMet = false
          break
        }
      }

      if (allConditionsMet) {
        count++
      }
    }

    return count
  }

  /**
   * AVERAGEIFS(average_range, criteria_range1, criteria1, [criteria_range2, criteria2, ...])
   * 多条件平均值
   */
  private static funcAverageIfs(argsStr: string, context: FormulaContext): number | null {
    const parts = this.splitArguments(argsStr)
    if (parts.length < 3) throw new Error('AVERAGEIFS 需要至少3个参数')
    if ((parts.length - 1) % 2 !== 0) throw new Error('AVERAGEIFS 参数格式错误：criteria_range 和 criteria 必须成对出现')

    // 第一个参数是求平均范围
    const avgValues = this.getColumnValuesFromArg(parts[0], context)
    const rowCount = avgValues.length

    // 解析所有条件
    const conditions: Array<(value: CellValue) => boolean> = []
    const criteriaRanges: CellValue[][] = []

    for (let i = 1; i < parts.length; i += 2) {
      const rangeValues = this.getColumnValuesFromArg(parts[i], context)
      const criteria = parts[i + 1].trim().replace(/^["']|["']$/g, '')
      criteriaRanges.push(rangeValues)
      conditions.push(this.parseCondition(criteria))
    }

    // 计算满足所有条件的行的平均值
    let sum = 0
    let count = 0
    for (let row = 0; row < rowCount; row++) {
      let allConditionsMet = true

      // 检查所有条件
      for (let c = 0; c < conditions.length; c++) {
        const rangeValue = criteriaRanges[c][row]
        if (!conditions[c](rangeValue)) {
          allConditionsMet = false
          break
        }
      }

      // 如果所有条件都满足，累加求平均范围的值
      if (allConditionsMet) {
        const val = avgValues[row]
        if (typeof val === 'number') {
          sum += val
          count++
        } else if (typeof val === 'string') {
          const num = parseFloat(val)
          if (!isNaN(num)) {
            sum += num
            count++
          }
        }
      }
    }

    return count > 0 ? sum / count : null
  }

  // ============ 查找函数 ============

  /**
   * VLOOKUP(lookup_value, table_range, col_index, [range_lookup])
   * 垂直查找 - 在第一列查找值，返回同行指定列的值
   *
   * table_range 支持两种格式：
   * 1. 单列: col1:* （仅用于 col_index=1）
   * 2. 多列: col1:*;col2:*;col3:* （使用分号分隔多列）
   */
  private static funcVlookup(argsStr: string, context: FormulaContext): CellValue {
    const parts = this.splitArguments(argsStr)
    if (parts.length < 3) throw new Error('VLOOKUP 需要至少3个参数')

    // 解析查找值
    const lookupArgs = this.parseArguments(parts[0], context)
    const lookupValue = lookupArgs[0]

    // 解析表格范围 - 支持多列（使用分号分隔）
    const rangeStr = parts[1].trim()
    const columnRanges = rangeStr.split(';').map(s => s.trim())

    if (columnRanges.length === 0) {
      throw new Error('无效的表格范围')
    }

    // 获取所有列的数据
    const tableColumns: CellValue[][] = []
    for (const colRange of columnRanges) {
      const colValues = this.getColumnValuesFromArg(colRange, context)
      tableColumns.push(colValues)
    }

    // 第一列用于查找
    const searchCol = tableColumns[0]
    if (!searchCol || searchCol.length === 0) {
      throw new Error('查找列为空')
    }

    // 解析返回列索引（1-based）
    const colIndexArgs = this.parseArguments(parts[2], context)
    const colIndex = this.toNumbers([colIndexArgs[0]])[0]
    if (!colIndex || colIndex < 1) throw new Error('列索引必须大于0')
    if (colIndex > tableColumns.length) {
      throw new Error(`列索引 ${colIndex} 超出范围（共 ${tableColumns.length} 列）`)
    }

    // 精确匹配 or 近似匹配（默认精确）
    const exactMatch = parts.length >= 4
      ? String(this.parseArguments(parts[3], context)[0]).toLowerCase() !== 'true'
      : true

    // 查找匹配的行
    let foundIndex = -1
    if (exactMatch) {
      // 精确匹配
      for (let i = 0; i < searchCol.length; i++) {
        const cellVal = searchCol[i]
        if (cellVal === lookupValue || String(cellVal) === String(lookupValue)) {
          foundIndex = i
          break
        }
      }
    } else {
      // 近似匹配：找到小于等于查找值的最大值（假设数据已排序）
      if (typeof lookupValue === 'number') {
        for (let i = 0; i < searchCol.length; i++) {
          const cellVal = searchCol[i]
          if (typeof cellVal === 'number' && cellVal <= lookupValue) {
            foundIndex = i
          } else if (typeof cellVal === 'number' && cellVal > lookupValue) {
            break // 已排序，后面的都不满足
          }
        }
      } else {
        // 非数字的近似匹配
        for (let i = 0; i < searchCol.length; i++) {
          const cellVal = String(searchCol[i])
          if (cellVal <= String(lookupValue)) {
            foundIndex = i
          }
        }
      }
    }

    if (foundIndex === -1) throw new Error('#N/A')

    // 返回指定列的值（col_index 从 1 开始）
    const targetCol = tableColumns[colIndex - 1]
    if (foundIndex >= targetCol.length) {
      throw new Error('#REF!')
    }

    return targetCol[foundIndex]
  }

  /**
   * HLOOKUP(lookup_value, table_range, row_index, [range_lookup])
   * 横向查找 - 在第一行查找值，返回同列指定行的值
   *
   * table_range 格式：使用分号分隔多列，如 col1:*;col2:*;col3:*
   * 第一行指每列的第一个值（row 0）
   */
  private static funcHlookup(argsStr: string, context: FormulaContext): CellValue {
    const parts = this.splitArguments(argsStr)
    if (parts.length < 3) throw new Error('HLOOKUP 需要至少3个参数')

    // 解析查找值
    const lookupArgs = this.parseArguments(parts[0], context)
    const lookupValue = lookupArgs[0]

    // 解析表格范围 - 支持多列（使用分号分隔）
    const rangeStr = parts[1].trim()
    const columnRanges = rangeStr.split(';').map(s => s.trim())

    if (columnRanges.length === 0) {
      throw new Error('无效的表格范围')
    }

    // 获取所有列的数据
    const tableColumns: CellValue[][] = []
    for (const colRange of columnRanges) {
      const colValues = this.getColumnValuesFromArg(colRange, context)
      tableColumns.push(colValues)
    }

    // 解析返回行索引（1-based）
    const rowIndexArgs = this.parseArguments(parts[2], context)
    const rowIndex = this.toNumbers([rowIndexArgs[0]])[0]
    if (!rowIndex || rowIndex < 1) throw new Error('行索引必须大于0')

    // 精确匹配 or 近似匹配（默认精确）
    const exactMatch = parts.length >= 4
      ? String(this.parseArguments(parts[3], context)[0]).toLowerCase() !== 'true'
      : true

    // 在第一行（每列的第一个值）中查找
    let foundColIndex = -1
    if (exactMatch) {
      // 精确匹配
      for (let col = 0; col < tableColumns.length; col++) {
        const firstRowValue = tableColumns[col][0]
        if (firstRowValue === lookupValue || String(firstRowValue) === String(lookupValue)) {
          foundColIndex = col
          break
        }
      }
    } else {
      // 近似匹配：找到小于等于查找值的最大值
      if (typeof lookupValue === 'number') {
        for (let col = 0; col < tableColumns.length; col++) {
          const firstRowValue = tableColumns[col][0]
          if (typeof firstRowValue === 'number' && firstRowValue <= lookupValue) {
            foundColIndex = col
          } else if (typeof firstRowValue === 'number' && firstRowValue > lookupValue) {
            break
          }
        }
      } else {
        for (let col = 0; col < tableColumns.length; col++) {
          const firstRowValue = String(tableColumns[col][0])
          if (firstRowValue <= String(lookupValue)) {
            foundColIndex = col
          }
        }
      }
    }

    if (foundColIndex === -1) throw new Error('#N/A')

    // 返回找到的列中指定行的值（rowIndex 从 1 开始）
    const targetCol = tableColumns[foundColIndex]
    const targetRowIndex = rowIndex - 1

    if (targetRowIndex >= targetCol.length) {
      throw new Error('#REF!')
    }

    return targetCol[targetRowIndex]
  }

  /**
   * INDEX(range, row_num, [col_num])
   * 返回指定位置的值
   */
  private static funcIndex(argsStr: string, context: FormulaContext): CellValue {
    const parts = this.splitArguments(argsStr)
    if (parts.length < 2) throw new Error('INDEX 需要至少2个参数')

    const rangeValues = this.getColumnValuesFromArg(parts[0], context)
    const rowNumArgs = this.parseArguments(parts[1], context)
    const rowNum = this.toNumbers([rowNumArgs[0]])[0]

    if (!rowNum || rowNum < 1 || rowNum > rangeValues.length) {
      throw new Error('#REF!')
    }

    return rangeValues[rowNum - 1]
  }

  /**
   * MATCH(lookup_value, lookup_array, [match_type])
   * 返回匹配项的位置（1-based）
   */
  private static funcMatch(argsStr: string, context: FormulaContext): number {
    const parts = this.splitArguments(argsStr)
    if (parts.length < 2) throw new Error('MATCH 需要至少2个参数')

    const lookupArgs = this.parseArguments(parts[0], context)
    const lookupValue = lookupArgs[0]
    const arrayValues = this.getColumnValuesFromArg(parts[1], context)

    // match_type: 0=精确匹配, 1=小于等于, -1=大于等于（默认0）
    const matchType = parts.length >= 3
      ? this.toNumbers(this.parseArguments(parts[2], context))[0] ?? 0
      : 0

    if (matchType === 0) {
      // 精确匹配
      for (let i = 0; i < arrayValues.length; i++) {
        if (arrayValues[i] === lookupValue || String(arrayValues[i]) === String(lookupValue)) {
          return i + 1
        }
      }
    } else if (matchType === 1) {
      // 找小于等于的最大值
      let lastMatch = -1
      for (let i = 0; i < arrayValues.length; i++) {
        const val = this.toNumbers([arrayValues[i]])[0]
        const lookup = this.toNumbers([lookupValue])[0]
        if (val !== undefined && lookup !== undefined && val <= lookup) {
          lastMatch = i
        }
      }
      if (lastMatch >= 0) return lastMatch + 1
    } else if (matchType === -1) {
      // 找大于等于的最小值
      for (let i = 0; i < arrayValues.length; i++) {
        const val = this.toNumbers([arrayValues[i]])[0]
        const lookup = this.toNumbers([lookupValue])[0]
        if (val !== undefined && lookup !== undefined && val >= lookup) {
          return i + 1
        }
      }
    }

    throw new Error('#N/A')
  }

  // ============ 错误处理函数 ============

  /**
   * IFERROR(value, value_if_error)
   * 如果公式求值出错，返回指定值；否则返回公式结果
   */
  private static funcIferror(argsStr: string, context: FormulaContext): CellValue {
    const parts = this.splitArguments(argsStr)
    if (parts.length < 2) throw new Error('IFERROR 需要2个参数')

    try {
      // 尝试计算第一个参数
      const valueExpr = parts[0].trim()
      const result = this.evaluateExpression(valueExpr, context)
      // 如果成功，返回结果
      return result
    } catch (error) {
      // 如果出错，返回第二个参数
      const errorValueArgs = this.parseArguments(parts[1], context)
      return errorValueArgs[0]
    }
  }

  /**
   * IFNA(value, value_if_na)
   * 如果值为 #N/A 错误，返回指定值；否则返回原值
   */
  private static funcIfna(argsStr: string, context: FormulaContext): CellValue {
    const parts = this.splitArguments(argsStr)
    if (parts.length < 2) throw new Error('IFNA 需要2个参数')

    try {
      // 尝试计算第一个参数
      const valueExpr = parts[0].trim()
      const result = this.evaluateExpression(valueExpr, context)
      return result
    } catch (error: any) {
      // 只有 #N/A 错误才返回备用值，其他错误继续抛出
      if (error.message === '#N/A') {
        const naValueArgs = this.parseArguments(parts[1], context)
        return naValueArgs[0]
      }
      throw error
    }
  }

  // ============ 逻辑函数 ============

  private static funcAnd(args: CellValue[]): boolean {
    for (const arg of args) {
      if (typeof arg === 'boolean' && !arg) return false
      if (typeof arg === 'number' && arg === 0) return false
      if (arg === null || arg === undefined) return false
      if (typeof arg === 'string' && arg.toLowerCase() === 'false') return false
    }
    return true
  }

  private static funcOr(args: CellValue[]): boolean {
    for (const arg of args) {
      if (typeof arg === 'boolean' && arg) return true
      if (typeof arg === 'number' && arg !== 0) return true
      if (typeof arg === 'string' && arg.toLowerCase() === 'true') return true
    }
    return false
  }

  private static funcNot(args: CellValue[]): boolean {
    const val = args[0]
    if (typeof val === 'boolean') return !val
    if (typeof val === 'number') return val === 0
    if (typeof val === 'string') return val.toLowerCase() !== 'true'
    return true
  }

  // ============ 扩展文本函数 ============

  private static funcLeft(args: CellValue[]): string {
    const str = String(args[0] ?? '')
    const num = this.toNumbers([args[1]])[0] ?? 1
    return str.slice(0, num)
  }

  private static funcRight(args: CellValue[]): string {
    const str = String(args[0] ?? '')
    const num = this.toNumbers([args[1]])[0] ?? 1
    return str.slice(-num)
  }

  private static funcMid(args: CellValue[]): string {
    const str = String(args[0] ?? '')
    const start = (this.toNumbers([args[1]])[0] ?? 1) - 1 // 1-based
    const len = this.toNumbers([args[2]])[0] ?? str.length
    return str.slice(start, start + len)
  }

  private static funcFind(args: CellValue[]): number {
    const findText = String(args[0] ?? '')
    const withinText = String(args[1] ?? '')
    const startNum = (this.toNumbers([args[2]])[0] ?? 1) - 1
    const pos = withinText.indexOf(findText, startNum)
    if (pos === -1) throw new Error('#VALUE!')
    return pos + 1 // 1-based
  }

  private static funcReplace(args: CellValue[]): string {
    const oldText = String(args[0] ?? '')
    const startNum = (this.toNumbers([args[1]])[0] ?? 1) - 1
    const numChars = this.toNumbers([args[2]])[0] ?? 0
    const newText = String(args[3] ?? '')
    return oldText.slice(0, startNum) + newText + oldText.slice(startNum + numChars)
  }

  private static funcSubstitute(args: CellValue[]): string {
    const text = String(args[0] ?? '')
    const oldText = String(args[1] ?? '')
    const newText = String(args[2] ?? '')
    const instance = this.toNumbers([args[3]])[0]

    if (instance) {
      // 替换第 n 次出现
      let count = 0
      return text.replace(new RegExp(oldText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), (match) => {
        count++
        return count === instance ? newText : match
      })
    }

    // 替换所有
    return text.split(oldText).join(newText)
  }

  private static funcText(args: CellValue[]): string {
    const value = args[0]
    const format = String(args[1] ?? '')

    // 简单的格式化支持
    if (typeof value === 'number') {
      if (format.includes('%')) {
        return (value * 100).toFixed(format.match(/0+/g)?.[0]?.length ?? 0) + '%'
      }
      if (format.includes('.')) {
        const decimals = (format.split('.')[1] ?? '').length
        return value.toFixed(decimals)
      }
    }

    return String(value ?? '')
  }

  private static funcValue(args: CellValue[]): number {
    const str = String(args[0] ?? '').replace(/[^0-9.-]/g, '')
    const num = parseFloat(str)
    if (isNaN(num)) throw new Error('#VALUE!')
    return num
  }

  // ============ 扩展日期函数 ============

  private static funcDateDif(args: CellValue[]): number {
    const startDate = this.parseDate(args[0])
    const endDate = this.parseDate(args[1])
    const unit = String(args[2] ?? 'D').toUpperCase()

    if (!startDate || !endDate) throw new Error('#VALUE!')

    const diffMs = endDate.getTime() - startDate.getTime()
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))

    switch (unit) {
      case 'D': return diffDays
      case 'M': return Math.floor(diffDays / 30)
      case 'Y': return Math.floor(diffDays / 365)
      default: return diffDays
    }
  }

  private static funcDateAdd(args: CellValue[]): string {
    const date = this.parseDate(args[0])
    const num = this.toNumbers([args[1]])[0] ?? 0
    const unit = String(args[2] ?? 'D').toUpperCase()

    if (!date) throw new Error('#VALUE!')

    const result = new Date(date)
    switch (unit) {
      case 'D': result.setDate(result.getDate() + num); break
      case 'M': result.setMonth(result.getMonth() + num); break
      case 'Y': result.setFullYear(result.getFullYear() + num); break
      default: result.setDate(result.getDate() + num)
    }

    return result.toISOString().split('T')[0]
  }

  private static funcEdate(args: CellValue[]): string {
    const date = this.parseDate(args[0])
    const months = this.toNumbers([args[1]])[0] ?? 0

    if (!date) throw new Error('#VALUE!')

    const result = new Date(date)
    result.setMonth(result.getMonth() + months)
    return result.toISOString().split('T')[0]
  }

  private static funcEomonth(args: CellValue[]): string {
    const date = this.parseDate(args[0])
    const months = this.toNumbers([args[1]])[0] ?? 0

    if (!date) throw new Error('#VALUE!')

    const result = new Date(date)
    result.setMonth(result.getMonth() + months + 1, 0) // 下月的第0天 = 本月最后一天
    return result.toISOString().split('T')[0]
  }

  private static funcWeekday(args: CellValue[]): number {
    const date = this.parseDate(args[0])
    if (!date) throw new Error('#VALUE!')
    return date.getDay() + 1 // 1=周日, 7=周六
  }

  // ============ 扩展数学函数 ============

  private static funcMod(args: CellValue[]): number {
    const num = this.toNumbers([args[0]])[0]
    const divisor = this.toNumbers([args[1]])[0]
    if (num === undefined || divisor === undefined || divisor === 0) {
      throw new Error('#DIV/0!')
    }
    return num % divisor
  }

  private static funcCeiling(args: CellValue[]): number {
    const num = this.toNumbers([args[0]])[0]
    const significance = this.toNumbers([args[1]])[0] ?? 1
    if (num === undefined) return 0
    return Math.ceil(num / significance) * significance
  }

  private static funcFloor(args: CellValue[]): number {
    const num = this.toNumbers([args[0]])[0]
    const significance = this.toNumbers([args[1]])[0] ?? 1
    if (num === undefined) return 0
    return Math.floor(num / significance) * significance
  }

  // ============ 信息函数 ============

  private static funcIsBlank(args: CellValue[]): boolean {
    const value = args[0]
    return value === null || value === undefined || value === ''
  }

  private static funcIsError(argsStr: string, context: FormulaContext): boolean {
    const parts = this.splitArguments(argsStr)
    if (parts.length < 1) return false

    try {
      const valueExpr = parts[0].trim()
      this.evaluateExpression(valueExpr, context)
      return false // 没有错误
    } catch {
      return true // 有错误
    }
  }

  private static funcIsNumber(args: CellValue[]): boolean {
    return typeof args[0] === 'number'
  }

  private static funcIsText(args: CellValue[]): boolean {
    return typeof args[0] === 'string'
  }

  private static funcIsLogical(args: CellValue[]): boolean {
    return typeof args[0] === 'boolean'
  }
}

// ============ 数据格式化 ============

export type DataFormat =
  | 'general'     // 通用
  | 'text'        // 文本
  | 'number'      // 数字
  | 'currency'    // 货币
  | 'percentage'  // 百分比
  | 'date'        // 日期
  | 'datetime'    // 日期时间

export interface FormatOptions {
  format: DataFormat
  decimals?: number        // 小数位数
  currencySymbol?: string  // 货币符号
  dateFormat?: string      // 日期格式
  thousandSeparator?: boolean // 千位分隔符
}

/**
 * 数据格式化工具
 */
export class DataFormatter {
  /**
   * 格式化值为显示字符串
   */
  static format(value: CellValue, options: FormatOptions): string {
    if (value === null || value === undefined) return ''

    switch (options.format) {
      case 'text':
        return String(value)

      case 'number':
        return this.formatNumber(value, options)

      case 'currency':
        return this.formatCurrency(value, options)

      case 'percentage':
        return this.formatPercentage(value, options)

      case 'date':
        return this.formatDate(value, options)

      case 'datetime':
        return this.formatDateTime(value, options)

      case 'general':
      default:
        return this.formatGeneral(value)
    }
  }

  private static formatGeneral(value: CellValue): string {
    if (typeof value === 'number') {
      // 自动格式化数字
      if (Number.isInteger(value)) {
        return value.toLocaleString()
      }
      return value.toLocaleString(undefined, { maximumFractionDigits: 6 })
    }
    return String(value)
  }

  private static formatNumber(value: CellValue, options: FormatOptions): string {
    const num = typeof value === 'number' ? value : parseFloat(String(value))
    if (isNaN(num)) return String(value)

    const decimals = options.decimals ?? 2
    const useThousandSeparator = options.thousandSeparator ?? true

    if (useThousandSeparator) {
      return num.toLocaleString(undefined, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })
    }
    return num.toFixed(decimals)
  }

  private static formatCurrency(value: CellValue, options: FormatOptions): string {
    const num = typeof value === 'number' ? value : parseFloat(String(value))
    if (isNaN(num)) return String(value)

    const symbol = options.currencySymbol ?? '¥'
    const decimals = options.decimals ?? 2

    const formatted = num.toLocaleString(undefined, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })

    return `${symbol}${formatted}`
  }

  private static formatPercentage(value: CellValue, options: FormatOptions): string {
    const num = typeof value === 'number' ? value : parseFloat(String(value))
    if (isNaN(num)) return String(value)

    const decimals = options.decimals ?? 1
    const percentage = num * 100

    return `${percentage.toFixed(decimals)}%`
  }

  private static formatDate(value: CellValue, options: FormatOptions): string {
    const date = new Date(String(value))
    if (isNaN(date.getTime())) return String(value)

    const format = options.dateFormat ?? 'YYYY-MM-DD'
    return this.applyDateFormat(date, format)
  }

  private static formatDateTime(value: CellValue, options: FormatOptions): string {
    const date = new Date(String(value))
    if (isNaN(date.getTime())) return String(value)

    const format = options.dateFormat ?? 'YYYY-MM-DD HH:mm'
    return this.applyDateFormat(date, format)
  }

  private static applyDateFormat(date: Date, format: string): string {
    const pad = (n: number) => n.toString().padStart(2, '0')

    return format
      .replace('YYYY', date.getFullYear().toString())
      .replace('MM', pad(date.getMonth() + 1))
      .replace('DD', pad(date.getDate()))
      .replace('HH', pad(date.getHours()))
      .replace('mm', pad(date.getMinutes()))
      .replace('ss', pad(date.getSeconds()))
  }

  /**
   * 解析格式化的字符串为原始值
   */
  static parse(formatted: string, options: FormatOptions): CellValue {
    switch (options.format) {
      case 'currency':
        // 去除货币符号和千位分隔符
        const cleaned = formatted.replace(/[^0-9.-]/g, '')
        return parseFloat(cleaned) || 0

      case 'percentage':
        // 去除百分号并转换
        const pctStr = formatted.replace('%', '').trim()
        const pct = parseFloat(pctStr)
        return isNaN(pct) ? 0 : pct / 100

      case 'number':
        // 去除千位分隔符
        const numStr = formatted.replace(/,/g, '')
        return parseFloat(numStr) || 0

      default:
        return formatted
    }
  }
}
