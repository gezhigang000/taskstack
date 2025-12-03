"""
代码执行器
安全地执行 AI 生成的 Python 代码
"""

import sys
import io
import traceback
from typing import Any, Dict, List, Optional
from contextlib import redirect_stdout, redirect_stderr
import ast


class CodeExecutor:
    """代码执行器 - 安全执行 Python 代码"""

    # 允许的内置函数
    ALLOWED_BUILTINS = {
        'abs', 'all', 'any', 'bool', 'dict', 'enumerate', 'filter',
        'float', 'format', 'frozenset', 'getattr', 'hasattr', 'hash',
        'int', 'isinstance', 'issubclass', 'iter', 'len', 'list',
        'map', 'max', 'min', 'next', 'object', 'ord', 'pow', 'print',
        'range', 'repr', 'reversed', 'round', 'set', 'slice', 'sorted',
        'str', 'sum', 'tuple', 'type', 'zip', 'True', 'False', 'None'
    }

    # 禁止的模块
    FORBIDDEN_MODULES = {
        'os', 'sys', 'subprocess', 'shutil', 'pathlib',
        'importlib', 'builtins', '__builtins__',
        'socket', 'http', 'urllib', 'ftplib', 'telnetlib',
        'pickle', 'marshal', 'shelve',
        'ctypes', 'multiprocessing', 'threading',
        'code', 'codeop', 'compile', 'exec', 'eval'
    }

    def __init__(self):
        self._dataframes: Dict[str, Any] = {}

    def execute(
        self,
        code: str,
        context: Optional[Dict[str, Any]] = None,
        timeout: int = 30
    ) -> Dict[str, Any]:
        """
        执行 Python 代码

        Args:
            code: 要执行的 Python 代码
            context: 预定义的变量上下文
            timeout: 执行超时时间（秒）

        Returns:
            执行结果，包含输出、错误和返回值
        """
        # 安全检查
        safety_check = self._check_code_safety(code)
        if not safety_check['safe']:
            return {
                'success': False,
                'error': f"代码安全检查失败: {safety_check['reason']}",
                'stdout': '',
                'stderr': '',
                'result': None
            }

        # 准备执行环境
        safe_globals = self._create_safe_globals()
        safe_locals = context.copy() if context else {}

        # 添加已存储的 DataFrame
        safe_locals['_dataframes'] = self._dataframes

        # 捕获输出
        stdout_capture = io.StringIO()
        stderr_capture = io.StringIO()

        result = None
        error = None

        try:
            with redirect_stdout(stdout_capture), redirect_stderr(stderr_capture):
                # 编译代码
                compiled = compile(code, '<user_code>', 'exec')

                # 执行代码
                exec(compiled, safe_globals, safe_locals)

                # 获取返回值（如果有）
                if '_result' in safe_locals:
                    result = safe_locals['_result']
                elif 'result' in safe_locals:
                    result = safe_locals['result']

                # 更新存储的 DataFrame
                if '_dataframes' in safe_locals:
                    self._dataframes.update(safe_locals['_dataframes'])

            return {
                'success': True,
                'stdout': stdout_capture.getvalue(),
                'stderr': stderr_capture.getvalue(),
                'result': self._serialize_result(result),
                'error': None
            }

        except Exception as e:
            return {
                'success': False,
                'stdout': stdout_capture.getvalue(),
                'stderr': stderr_capture.getvalue(),
                'result': None,
                'error': str(e),
                'traceback': traceback.format_exc()
            }

    def execute_pandas(
        self,
        code: str,
        dataframes: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """
        执行 pandas 相关代码

        Args:
            code: pandas 代码
            dataframes: 可用的 DataFrame 字典 {name: data}

        Returns:
            执行结果
        """
        try:
            import pandas as pd
            import numpy as np
        except ImportError:
            return {
                'success': False,
                'error': "pandas 或 numpy 未安装"
            }

        # 准备 DataFrame 上下文
        context = {
            'pd': pd,
            'np': np,
        }

        # 加载传入的 DataFrame
        if dataframes:
            for name, data in dataframes.items():
                if isinstance(data, dict):
                    if 'rows' in data:
                        # 从行数据创建 DataFrame
                        context[name] = pd.DataFrame(data['rows'])
                    elif 'columns' in data and 'data' in data:
                        context[name] = pd.DataFrame(data['data'], columns=data['columns'])
                    else:
                        context[name] = pd.DataFrame(data)
                elif isinstance(data, list):
                    context[name] = pd.DataFrame(data)
                else:
                    context[name] = data

        # 添加已存储的 DataFrame
        for name, df in self._dataframes.items():
            if name not in context:
                context[name] = df

        # 执行代码
        result = self.execute(code, context)

        # 如果结果是 DataFrame，转换为可序列化格式
        if result['success'] and result['result'] is not None:
            result['result'] = self._serialize_result(result['result'])

        return result

    def _check_code_safety(self, code: str) -> Dict[str, Any]:
        """检查代码安全性"""
        try:
            tree = ast.parse(code)
        except SyntaxError as e:
            return {'safe': False, 'reason': f'语法错误: {e}'}

        for node in ast.walk(tree):
            # 检查导入语句
            if isinstance(node, ast.Import):
                for alias in node.names:
                    module = alias.name.split('.')[0]
                    if module in self.FORBIDDEN_MODULES:
                        return {'safe': False, 'reason': f'禁止导入模块: {module}'}

            elif isinstance(node, ast.ImportFrom):
                if node.module:
                    module = node.module.split('.')[0]
                    if module in self.FORBIDDEN_MODULES:
                        return {'safe': False, 'reason': f'禁止导入模块: {module}'}

            # 检查危险函数调用
            elif isinstance(node, ast.Call):
                if isinstance(node.func, ast.Name):
                    if node.func.id in ('exec', 'eval', 'compile', '__import__'):
                        return {'safe': False, 'reason': f'禁止调用函数: {node.func.id}'}
                elif isinstance(node.func, ast.Attribute):
                    if node.func.attr in ('system', 'popen', 'spawn', 'call'):
                        return {'safe': False, 'reason': f'禁止调用方法: {node.func.attr}'}

            # 检查文件操作
            elif isinstance(node, ast.Call):
                if isinstance(node.func, ast.Name):
                    if node.func.id == 'open':
                        return {'safe': False, 'reason': '禁止使用 open 函数'}

        return {'safe': True, 'reason': None}

    def _create_safe_globals(self) -> Dict[str, Any]:
        """创建安全的全局命名空间"""
        import builtins

        safe_builtins = {}
        for name in self.ALLOWED_BUILTINS:
            if hasattr(builtins, name):
                safe_builtins[name] = getattr(builtins, name)

        # 添加安全的模块
        try:
            import pandas as pd
            import numpy as np
            import json
            import math
            import re
            import datetime
            from collections import defaultdict, Counter, OrderedDict

            return {
                '__builtins__': safe_builtins,
                'pd': pd,
                'np': np,
                'json': json,
                'math': math,
                're': re,
                'datetime': datetime,
                'defaultdict': defaultdict,
                'Counter': Counter,
                'OrderedDict': OrderedDict,
            }
        except ImportError:
            return {'__builtins__': safe_builtins}

    def _serialize_result(self, result: Any) -> Any:
        """序列化执行结果"""
        if result is None:
            return None

        # pandas DataFrame
        try:
            import pandas as pd
            if isinstance(result, pd.DataFrame):
                return {
                    '_type': 'DataFrame',
                    'columns': list(result.columns),
                    'rows': result.fillna('').to_dict(orient='records'),
                    'shape': list(result.shape),
                    'dtypes': {col: str(dtype) for col, dtype in result.dtypes.items()}
                }
            elif isinstance(result, pd.Series):
                return {
                    '_type': 'Series',
                    'name': result.name,
                    'data': result.fillna('').to_list(),
                    'dtype': str(result.dtype)
                }
        except ImportError:
            pass

        # numpy array
        try:
            import numpy as np
            if isinstance(result, np.ndarray):
                return {
                    '_type': 'ndarray',
                    'data': result.tolist(),
                    'shape': list(result.shape),
                    'dtype': str(result.dtype)
                }
            elif isinstance(result, (np.integer, np.floating)):
                return float(result)
        except ImportError:
            pass

        # 基本类型
        if isinstance(result, (str, int, float, bool)):
            return result

        # 列表和元组
        if isinstance(result, (list, tuple)):
            return [self._serialize_result(item) for item in result]

        # 字典
        if isinstance(result, dict):
            return {k: self._serialize_result(v) for k, v in result.items()}

        # 其他类型转字符串
        return str(result)

    def store_dataframe(self, name: str, data: Any) -> Dict[str, Any]:
        """存储 DataFrame 供后续使用"""
        try:
            import pandas as pd

            if isinstance(data, pd.DataFrame):
                self._dataframes[name] = data
            elif isinstance(data, dict):
                if 'rows' in data:
                    self._dataframes[name] = pd.DataFrame(data['rows'])
                else:
                    self._dataframes[name] = pd.DataFrame(data)
            elif isinstance(data, list):
                self._dataframes[name] = pd.DataFrame(data)
            else:
                return {'success': False, 'error': '不支持的数据类型'}

            return {
                'success': True,
                'name': name,
                'shape': list(self._dataframes[name].shape)
            }
        except Exception as e:
            return {'success': False, 'error': str(e)}

    def get_dataframe(self, name: str) -> Dict[str, Any]:
        """获取存储的 DataFrame"""
        if name not in self._dataframes:
            return {'success': False, 'error': f'DataFrame 不存在: {name}'}

        df = self._dataframes[name]
        return {
            'success': True,
            'name': name,
            'columns': list(df.columns),
            'rows': df.fillna('').to_dict(orient='records'),
            'shape': list(df.shape)
        }

    def list_dataframes(self) -> Dict[str, Any]:
        """列出所有存储的 DataFrame"""
        return {
            'dataframes': [
                {
                    'name': name,
                    'shape': list(df.shape),
                    'columns': list(df.columns)
                }
                for name, df in self._dataframes.items()
            ]
        }

    def clear_dataframes(self) -> Dict[str, Any]:
        """清除所有存储的 DataFrame"""
        count = len(self._dataframes)
        self._dataframes.clear()
        return {'cleared': count}
