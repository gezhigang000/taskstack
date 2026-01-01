# TaskStack

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Electron](https://img.shields.io/badge/Electron-28-47848F.svg)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB.svg)](https://reactjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6.svg)](https://www.typescriptlang.org/)

[中文文档](README_CN.md)

**TaskStack** is an AI-Native Desktop Application built on top of Large Language Models. It's a desktop application developed with Electron + React + TypeScript, focused on using AI to manage projects, documents, and spreadsheets.

## Features

### Core Features

- **Project Management** - Create and manage multiple projects, each containing multiple categories and documents
- **AI-Driven Spreadsheet Processing** - Create, edit, and analyze spreadsheets through natural language instructions
  - **HyperFormula Engine** - Supports 450+ Excel functions including SUM, AVERAGE, IF, VLOOKUP, etc.
  - **Formula Calculation** - Automatic cell formula calculation with cross-cell references and dependency updates
  - **Smart Type Conversion** - Automatic numeric type recognition during Excel import for correct formula calculation
- **Document Parsing** - Upload and parse PDF, Word (docx/doc), Excel (xlsx/xls) files
  - **Auto Document Creation** - Uploading Excel auto-creates spreadsheets, uploading Word auto-creates Markdown documents
  - **Smart Deduplication** - Automatically adds suffix to duplicate names (e.g., "Table(2)") to avoid overwriting
- **Cross-Project Data Access** - AI can access and analyze documents and spreadsheet data from different projects
- **Conversation History** - Save and load AI conversation history
- **Auto UI Refresh** - Interface automatically updates after document operations

### AI Provider Support

| Provider | Models |
|----------|--------|
| **Ollama** (Local) | llama3.2, qwen2.5, deepseek-coder, etc. |
| **OpenAI** | GPT-4o, GPT-4, GPT-3.5-turbo |
| **Anthropic Claude** | claude-sonnet-4, Claude 3 series |
| **Qwen** | qwen-plus, qwen-turbo, qwen-max |
| **DeepSeek** | deepseek-chat, deepseek-coder |

### Python Engine (Optional)

With Python engine enabled, AI can perform advanced data analysis:
- Statistical data analysis
- Data visualization charts
- Machine learning models
- Custom data processing scripts

---

## Tech Stack

| Category | Technology |
|----------|------------|
| Framework | Electron 28 |
| Frontend | React 18 + TypeScript 5 |
| Styling | Tailwind CSS 3 |
| Build | Vite 5 |
| AI SDK | OpenAI SDK, Anthropic SDK, Ollama SDK |
| Document Processing | pdf-parse, mammoth, xlsx |
| Formula Engine | HyperFormula (450+ Excel functions) |

---

## Project Structure

```
taskstack/
├── src/
│   ├── main/                    # Electron main process
│   │   ├── index.ts             # Main process entry, IPC handlers
│   │   ├── preload.ts           # Preload script, exposes API to renderer
│   │   └── services/
│   │       ├── ai-service.ts    # AI service, multi-model support
│   │       ├── config-store.ts  # Configuration storage
│   │       ├── document-parser.ts   # Document parser
│   │       ├── project-service.ts   # Project management service
│   │       ├── python-bridge.ts     # Python engine bridge
│   │       ├── spreadsheet-service.ts # Spreadsheet service
│   │       └── workspace-agent.ts   # Workspace AI agent
│   │
│   ├── renderer/                # Renderer process (React)
│   │   ├── App.tsx              # Main application component
│   │   ├── main.tsx             # Renderer process entry
│   │   └── components/
│   │       ├── ChatView.tsx     # Chat view
│   │       ├── ChatInput.tsx    # Chat input
│   │       ├── ChatMessage.tsx  # Message component
│   │       ├── SettingsModal.tsx # Settings modal
│   │       ├── Sidebar.tsx      # Sidebar
│   │       ├── TitleBar.tsx     # Title bar
│   │       └── WorkspaceView.tsx # Workspace view
│   │
│   └── shared/                  # Shared type definitions
│       └── types.ts
│
├── python/                      # Python engine
├── docs/                        # Documentation
├── build/                       # Build resources
└── release/                     # Package output
```

---

## Getting Started

### Requirements

- Node.js >= 18 (recommended v22.x)
- npm >= 9
- (Optional) Python >= 3.8 (for advanced data analysis)

### Quick Start

```bash
# 1. Clone repository
git clone https://github.com/gezhigang000/taskstack.git
cd taskstack

# 2. Install dependencies
npm install

# 3. Start development mode
npm run dev
```

### Development Commands

```bash
# Start both renderer and main process
npm run dev

# Or start separately
npm run dev:renderer  # Start Vite dev server (http://localhost:5173)
npm run dev:main      # Compile and start Electron
```

### Build

```bash
# Build all
npm run build

# Build renderer only
npm run build:renderer

# Build main process only
npm run build:main
```

### Package

```bash
# Package for current platform
npm run package

# Package for macOS
npm run package:mac

# Package for Windows
npm run package:win
```

### Python Engine Setup (Optional)

For advanced data analysis features:

```bash
# Create virtual environment
cd python
python3 -m venv venv

# Activate virtual environment
# macOS/Linux:
source venv/bin/activate
# Windows:
.\venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt
```

---

## AI Actions System

WorkspaceAgent uses an Action system to interact with AI. AI can return the following action types:

| Action | Description |
|--------|-------------|
| `create_spreadsheet` | Create new spreadsheet (structure only) |
| `add_rows` | Add data rows to spreadsheet |
| `update_cell` | Update cell |
| `delete_row` | Delete row |
| `add_column` | Add column |
| `list_projects` | List all projects |
| `list_project_documents` | List project documents |
| `get_document_content` | Get document content |
| `get_spreadsheet_data` | Get spreadsheet data |
| `create_document` | Create document |
| `run_analysis` | Run Python analysis |
| `message` | Return message to user |

---

## Configuration

Application configuration is stored in the system user data directory:
- macOS: `~/Library/Application Support/taskstack/config.json`
- Windows: `%APPDATA%/taskstack/config.json`
- Linux: `~/.config/taskstack/config.json`

### AI Configuration Example

```json
{
  "ai": {
    "defaultProvider": "ollama",
    "ollama": {
      "baseUrl": "http://localhost:11434",
      "defaultModel": "llama3.2"
    },
    "openai": {
      "apiKey": "sk-...",
      "defaultModel": "gpt-4o"
    },
    "claude": {
      "apiKey": "sk-ant-...",
      "defaultModel": "claude-sonnet-4"
    }
  }
}
```

---

## Documentation

- **[Changelog](./CHANGELOG.md)** - Latest features and bug fixes
- **[Spreadsheet Technical Docs](./docs/SPREADSHEET_TECHNICAL.md)** - Detailed technical implementation
- **[User Guide](./docs/USER_GUIDE.md)** - Feature usage guide
- **[Testing Guide](./TESTING.md)** - Testing instructions
- **[Development Guide](./CLAUDE.md)** - Developer guide

---

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request
