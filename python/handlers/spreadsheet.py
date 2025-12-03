"""
电子表格处理器
使用 pandas 进行强大的数据操作
"""

import pandas as pd
import numpy as np
from typing import Any, Dict, List, Optional, Union
from io import BytesIO
import json


class SpreadsheetHandler:
    """电子表格处理器"""

    def __init__(self):
        # 存储活动的 DataFrame
        self._dataframes: Dict[str, pd.DataFrame] = {}

    def create(
        self,
        name: str,
        columns: List[Dict[str, str]],
        data: Optional[List[Dict[str, Any]]] = None
    ) -> Dict[str, Any]:
        """创建新的电子表格"""
        col_names = [c['name'] for c in columns]
        col_keys = [c.get('key', c['name']) for c in columns]

        if data:
            df = pd.DataFrame(data)
            # 重命名列以匹配
            df.columns = col_keys[:len(df.columns)]
        else:
            df = pd.DataFrame(columns=col_keys)

        self._dataframes[name] = df

        return {
            'name': name,
            'columns': col_keys,
            'row_count': len(df),
            'preview': self._get_preview(df)
        }

    def load(self, file_path: str, sheet_name: Optional[str] = None) -> Dict[str, Any]:
        """从文件加载电子表格"""
        ext = file_path.lower().split('.')[-1]

        if ext in ('xlsx', 'xls'):
            if sheet_name:
                df = pd.read_excel(file_path, sheet_name=sheet_name)
            else:
                df = pd.read_excel(file_path)
        elif ext == 'csv':
            df = pd.read_csv(file_path)
        elif ext == 'json':
            df = pd.read_json(file_path)
        else:
            raise ValueError(f'不支持的文件格式: {ext}')

        name = file_path.split('/')[-1].split('.')[0]
        self._dataframes[name] = df

        return {
            'name': name,
            'columns': list(df.columns),
            'row_count': len(df),
            'dtypes': {col: str(dtype) for col, dtype in df.dtypes.items()},
            'preview': self._get_preview(df)
        }

    def save(
        self,
        name: str,
        file_path: str,
        sheet_name: str = 'Sheet1'
    ) -> Dict[str, Any]:
        """保存电子表格到文件"""
        if name not in self._dataframes:
            raise ValueError(f'表格不存在: {name}')

        df = self._dataframes[name]
        ext = file_path.lower().split('.')[-1]

        if ext == 'xlsx':
            df.to_excel(file_path, sheet_name=sheet_name, index=False)
        elif ext == 'csv':
            df.to_csv(file_path, index=False)
        elif ext == 'json':
            df.to_json(file_path, orient='records', force_ascii=False)
        else:
            raise ValueError(f'不支持的文件格式: {ext}')

        return {'saved': file_path, 'rows': len(df)}

    def add_column(
        self,
        name: str,
        column_name: str,
        default_value: Any = None,
        dtype: Optional[str] = None,
        formula: Optional[str] = None,
        position: Optional[int] = None
    ) -> Dict[str, Any]:
        """添加列"""
        if name not in self._dataframes:
            raise ValueError(f'表格不存在: {name}')

        df = self._dataframes[name]

        if formula:
            # 执行公式（使用 pandas eval）
            try:
                df[column_name] = df.eval(formula)
            except Exception as e:
                raise ValueError(f'公式执行失败: {e}')
        else:
            df[column_name] = default_value

        if dtype:
            df[column_name] = df[column_name].astype(dtype)

        # 调整列位置
        if position is not None and 0 <= position < len(df.columns):
            cols = list(df.columns)
            cols.remove(column_name)
            cols.insert(position, column_name)
            df = df[cols]
            self._dataframes[name] = df

        return {
            'columns': list(df.columns),
            'row_count': len(df)
        }

    def remove_column(self, name: str, column_name: str) -> Dict[str, Any]:
        """删除列"""
        if name not in self._dataframes:
            raise ValueError(f'表格不存在: {name}')

        df = self._dataframes[name]
        df.drop(columns=[column_name], inplace=True)

        return {
            'columns': list(df.columns),
            'row_count': len(df)
        }

    def add_rows(
        self,
        name: str,
        rows: List[Dict[str, Any]]
    ) -> Dict[str, Any]:
        """添加行"""
        if name not in self._dataframes:
            raise ValueError(f'表格不存在: {name}')

        df = self._dataframes[name]
        new_df = pd.DataFrame(rows)
        self._dataframes[name] = pd.concat([df, new_df], ignore_index=True)

        return {
            'row_count': len(self._dataframes[name]),
            'added': len(rows)
        }

    def update_cells(
        self,
        name: str,
        updates: List[Dict[str, Any]]
    ) -> Dict[str, Any]:
        """批量更新单元格
        updates: [{'row': 0, 'column': 'col_name', 'value': 'new_value'}, ...]
        """
        if name not in self._dataframes:
            raise ValueError(f'表格不存在: {name}')

        df = self._dataframes[name]

        for update in updates:
            row = update['row']
            col = update['column']
            value = update['value']

            if 0 <= row < len(df) and col in df.columns:
                df.at[row, col] = value

        return {'updated': len(updates)}

    def filter_rows(
        self,
        name: str,
        condition: str
    ) -> Dict[str, Any]:
        """筛选行
        condition: pandas query 语法，如 "age > 18 and city == 'Beijing'"
        """
        if name not in self._dataframes:
            raise ValueError(f'表格不存在: {name}')

        df = self._dataframes[name]
        filtered = df.query(condition)

        # 创建筛选结果副本
        result_name = f'{name}_filtered'
        self._dataframes[result_name] = filtered.reset_index(drop=True)

        return {
            'name': result_name,
            'row_count': len(filtered),
            'preview': self._get_preview(filtered)
        }

    def sort_rows(
        self,
        name: str,
        by: Union[str, List[str]],
        ascending: bool = True
    ) -> Dict[str, Any]:
        """排序"""
        if name not in self._dataframes:
            raise ValueError(f'表格不存在: {name}')

        df = self._dataframes[name]
        df.sort_values(by=by, ascending=ascending, inplace=True)
        df.reset_index(drop=True, inplace=True)

        return {
            'row_count': len(df),
            'preview': self._get_preview(df)
        }

    def get_stats(
        self,
        name: str,
        columns: Optional[List[str]] = None
    ) -> Dict[str, Any]:
        """获取统计信息"""
        if name not in self._dataframes:
            raise ValueError(f'表格不存在: {name}')

        df = self._dataframes[name]

        if columns:
            df = df[columns]

        stats = {}

        for col in df.columns:
            col_stats = {
                'count': int(df[col].count()),
                'null_count': int(df[col].isna().sum()),
                'unique': int(df[col].nunique())
            }

            if pd.api.types.is_numeric_dtype(df[col]):
                col_stats.update({
                    'sum': float(df[col].sum()),
                    'mean': float(df[col].mean()),
                    'std': float(df[col].std()) if len(df) > 1 else 0,
                    'min': float(df[col].min()),
                    'max': float(df[col].max()),
                    'median': float(df[col].median())
                })

            stats[col] = col_stats

        return {
            'total_rows': len(df),
            'columns': stats
        }

    def create_pivot(
        self,
        name: str,
        index: Union[str, List[str]],
        columns: Optional[Union[str, List[str]]] = None,
        values: Optional[Union[str, List[str]]] = None,
        aggfunc: str = 'sum'
    ) -> Dict[str, Any]:
        """创建数据透视表"""
        if name not in self._dataframes:
            raise ValueError(f'表格不存在: {name}')

        df = self._dataframes[name]

        pivot = pd.pivot_table(
            df,
            index=index,
            columns=columns,
            values=values,
            aggfunc=aggfunc,
            fill_value=0
        )

        result_name = f'{name}_pivot'
        self._dataframes[result_name] = pivot.reset_index()

        return {
            'name': result_name,
            'shape': list(pivot.shape),
            'preview': self._get_preview(pivot.reset_index())
        }

    def merge_sheets(
        self,
        left_name: str,
        right_name: str,
        on: Union[str, List[str]],
        how: str = 'inner'
    ) -> Dict[str, Any]:
        """合并两个表格"""
        if left_name not in self._dataframes:
            raise ValueError(f'表格不存在: {left_name}')
        if right_name not in self._dataframes:
            raise ValueError(f'表格不存在: {right_name}')

        left = self._dataframes[left_name]
        right = self._dataframes[right_name]

        merged = pd.merge(left, right, on=on, how=how)

        result_name = f'{left_name}_{right_name}_merged'
        self._dataframes[result_name] = merged

        return {
            'name': result_name,
            'row_count': len(merged),
            'columns': list(merged.columns),
            'preview': self._get_preview(merged)
        }

    def to_json(self, name: str) -> Dict[str, Any]:
        """将表格转为 JSON 格式"""
        if name not in self._dataframes:
            raise ValueError(f'表格不存在: {name}')

        df = self._dataframes[name]

        return {
            'name': name,
            'columns': [
                {'key': col, 'name': col, 'dtype': str(df[col].dtype)}
                for col in df.columns
            ],
            'rows': df.to_dict(orient='records'),
            'row_count': len(df)
        }

    def from_json(
        self,
        name: str,
        columns: List[Dict[str, str]],
        rows: List[Dict[str, Any]]
    ) -> Dict[str, Any]:
        """从 JSON 数据创建表格"""
        df = pd.DataFrame(rows)

        # 确保列顺序
        col_keys = [c.get('key', c['name']) for c in columns]
        existing_cols = [c for c in col_keys if c in df.columns]
        df = df[existing_cols]

        self._dataframes[name] = df

        return {
            'name': name,
            'columns': list(df.columns),
            'row_count': len(df)
        }

    def _get_preview(self, df: pd.DataFrame, max_rows: int = 10) -> List[Dict[str, Any]]:
        """获取预览数据"""
        preview_df = df.head(max_rows)
        # 处理 NaN 值
        preview_df = preview_df.fillna('')
        return preview_df.to_dict(orient='records')
