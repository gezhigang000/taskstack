#!/usr/bin/env python3
"""
TaskStack Python 引擎
通过 stdio JSON-RPC 与 Electron 主进程通信
"""

import sys
import json
import traceback
from typing import Any, Dict, Optional

# 导入处理器
from handlers.spreadsheet import SpreadsheetHandler
from handlers.document import DocumentHandler
from handlers.executor import CodeExecutor


class Engine:
    """Python 引擎主类"""

    def __init__(self):
        self.spreadsheet = SpreadsheetHandler()
        self.document = DocumentHandler()
        self.executor = CodeExecutor()

        # 注册方法
        self.methods = {
            # 表格操作
            'spreadsheet.create': self.spreadsheet.create,
            'spreadsheet.load': self.spreadsheet.load,
            'spreadsheet.save': self.spreadsheet.save,
            'spreadsheet.add_column': self.spreadsheet.add_column,
            'spreadsheet.remove_column': self.spreadsheet.remove_column,
            'spreadsheet.add_rows': self.spreadsheet.add_rows,
            'spreadsheet.update_cells': self.spreadsheet.update_cells,
            'spreadsheet.filter': self.spreadsheet.filter_rows,
            'spreadsheet.sort': self.spreadsheet.sort_rows,
            'spreadsheet.stats': self.spreadsheet.get_stats,
            'spreadsheet.pivot': self.spreadsheet.create_pivot,
            'spreadsheet.merge': self.spreadsheet.merge_sheets,
            'spreadsheet.to_json': self.spreadsheet.to_json,
            'spreadsheet.from_json': self.spreadsheet.from_json,

            # 文档操作
            'document.parse_pdf': self.document.parse_pdf,
            'document.parse_word': self.document.parse_word,
            'document.parse_excel': self.document.parse_excel,
            'document.create_word': self.document.create_word,
            'document.create_pdf': self.document.create_pdf,
            'document.create_excel': self.document.create_excel,

            # 代码执行
            'code.execute': self.executor.execute,
            'code.execute_pandas': self.executor.execute_pandas,

            # 系统
            'system.ping': lambda: {'status': 'ok', 'version': '0.1.0'},
            'system.capabilities': self._get_capabilities,
        }

    def _get_capabilities(self) -> Dict[str, Any]:
        """返回引擎能力"""
        return {
            'spreadsheet': [
                'create', 'load', 'save',
                'add_column', 'remove_column',
                'add_rows', 'update_cells',
                'filter', 'sort', 'stats', 'pivot', 'merge'
            ],
            'document': [
                'parse_pdf', 'parse_word', 'parse_excel',
                'create_word', 'create_pdf', 'create_excel'
            ],
            'code': ['execute', 'execute_pandas'],
        }

    def handle_request(self, request: Dict[str, Any]) -> Dict[str, Any]:
        """处理单个请求"""
        req_id = request.get('id')
        method = request.get('method')
        params = request.get('params', {})

        if method not in self.methods:
            return {
                'id': req_id,
                'error': {
                    'code': -32601,
                    'message': f'Method not found: {method}'
                }
            }

        try:
            result = self.methods[method](**params) if params else self.methods[method]()
            return {
                'id': req_id,
                'result': result
            }
        except Exception as e:
            return {
                'id': req_id,
                'error': {
                    'code': -32000,
                    'message': str(e),
                    'data': traceback.format_exc()
                }
            }

    def run(self):
        """主循环：从 stdin 读取请求，写响应到 stdout"""
        # 发送就绪信号
        self._send({'type': 'ready', 'version': '0.1.0'})

        for line in sys.stdin:
            line = line.strip()
            if not line:
                continue

            try:
                request = json.loads(line)
                response = self.handle_request(request)
                self._send(response)
            except json.JSONDecodeError as e:
                self._send({
                    'error': {
                        'code': -32700,
                        'message': f'Parse error: {e}'
                    }
                })

    def _send(self, data: Dict[str, Any]):
        """发送响应到 stdout"""
        print(json.dumps(data, ensure_ascii=False, default=str), flush=True)


def main():
    engine = Engine()
    engine.run()


if __name__ == '__main__':
    main()
