#!/bin/bash

# TaskStack 开发环境启动脚本

echo "🚀 正在启动 TaskStack 开发环境..."

# 清理旧的进程
echo "📦 清理旧进程..."
pkill -f "vite" 2>/dev/null
pkill -f "electron.*taskstack" 2>/dev/null
sleep 1

# 确保端口可用
echo "🔌 释放端口 5173..."
lsof -ti:5173 | xargs kill -9 2>/dev/null

# 构建主进程
echo "🔨 构建主进程..."
npm run build:main

# 启动开发服务器
echo "✨ 启动开发服务器..."
npm run dev

# 注意：按 Ctrl+C 停止
