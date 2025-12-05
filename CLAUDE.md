# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**TaskStack** is an **AI-Native Desktop Application** built with Electron + React + TypeScript. It's a productivity tool that leverages LLMs for intelligent document management, data analysis, and spreadsheet operations with multi-provider AI support (Ollama, OpenAI, Claude, Qwen, DeepSeek).

**Core Architecture**: Electron main process (Node.js + services) communicates via IPC with React renderer process. Main process exposes 50+ IPC handlers for AI, project management, document processing, spreadsheet operations, and integrations.

## Development Setup

### Environment Requirements
- Node.js >= 18 (recommended v22.x)
- npm >= 9
- (Optional) Python >= 3.8 for advanced data analysis features

### Key NPM Commands

```bash
# Development
npm run dev                    # Concurrent Vite + Electron (preferred for development)
npm run dev:renderer          # Start Vite dev server only (port 5173)
npm run dev:main              # Build main process + launch Electron

# Building
npm run build                 # Build both renderer (Vite) and main (TypeScript)
npm run build:renderer        # Vite build only
npm run build:main            # TypeScript compilation only
npm run lint                  # ESLint code checking
npm run typecheck             # TypeScript validation

# Testing
npm test                      # Run unit/component tests (watch mode)
npm run test:run              # Run unit/component tests (single run)
npm run test:coverage         # Generate coverage report
npm run test:ui               # Interactive test UI
npm run test:e2e              # Run E2E tests (requires built app)
npm run test:e2e:ui           # E2E tests with UI
npm run test:e2e:debug        # E2E tests in debug mode

# Packaging
npm run package               # Package for current platform
npm run package:mac           # Package for macOS (DMG + ZIP)
npm run package:win           # Package for Windows (NSIS + Portable)
```

### Development Workflow

For active development, use `npm run dev` in one terminal—it concurrently runs Vite dev server and builds/launches Electron, with automatic reloading.

Alternatively, run in two terminals:
1. Terminal 1: `npm run dev:renderer` (Vite dev server at http://localhost:5173)
2. Terminal 2: `npm run build:main && NODE_ENV=development npx electron dist/main/main/index.js`

## Codebase Structure

### Directory Organization

```
src/
├── main/                              # Electron main process (Node.js)
│   ├── index.ts                      # Main entry, BrowserWindow, 50+ IPC handlers
│   ├── preload.ts                    # Preload script exposing safe APIs to renderer
│   └── services/                     # Business logic (8.5K LOC)
│       ├── ai-service.ts             # Multi-provider AI orchestration
│       ├── workspace-agent.ts        # Core AI agent for workspace operations
│       ├── project-service.ts        # Project/document/category management
│       ├── spreadsheet-service.ts    # Excel/spreadsheet operations
│       ├── document-parser.ts        # PDF/Word/Excel parsing
│       ├── formula-engine.ts         # Spreadsheet formula evaluation
│       ├── python-bridge.ts          # Python subprocess communication
│       ├── export-service.ts         # PDF/Word export functionality
│       ├── credential-manager.ts     # API key/credential storage
│       ├── tool-manager.ts           # External tool integration
│       ├── integration-manager.ts    # Third-party integrations (DingTalk, etc.)
│       ├── whisper-service.ts        # Voice transcription
│       ├── config-store.ts           # Configuration persistence
│       └── __tests__/                # Service unit tests
│
├── renderer/                          # React UI (Vite + React)
│   ├── App.tsx                       # Root component with routing
│   ├── main.tsx                      # React DOM entry
│   ├── components/                   # UI components
│   │   ├── ChatView.tsx              # AI chat interface
│   │   ├── WorkspaceView.tsx         # Spreadsheet editor
│   │   ├── SettingsModal.tsx         # Configuration UI
│   │   ├── Sidebar.tsx               # Navigation
│   │   ├── IntegrationsSettings.tsx  # Integration config
│   │   ├── ToolsSettings.tsx         # Tools configuration
│   │   ├── AIAgentsSettings.tsx      # AI model selection
│   │   └── __tests__/                # Component tests
│   └── styles/
│       └── globals.css               # Global Tailwind styles
│
├── shared/
│   └── types.ts                      # Shared types (Message, ChatOptions, etc.)
│
└── test/
    ├── setup.ts                      # Vitest setup with mocked Electron APIs
    └── e2e/
        └── app.spec.ts               # Playwright E2E tests
```

### Build Output
- `dist/main/` - Compiled main process
- `dist/renderer/` - Compiled React app (from Vite)
- `release/` - Packaged applications

## Key Architectural Patterns

### IPC Communication
Main process exposes handlers for:
- **AI**: `ai:chat`, `ai:stream`, `ai:check-ollama`
- **Config**: `config:get`, `config:set`
- **Projects**: `project:create`, `project:list`, `project:get`, etc.
- **Documents**: `document:create`, `document:list`, `document:update`, etc.
- **Workspace**: `workspace:setProject`, `workspace:setDocument`, `workspace:process`
- **Tools**: `tools:create`, `tools:list`, `tools:execute`
- **Integrations**: `integrations:list`, `integrations:save`
- **File Operations**: `file:select`, `file:parse`, `file:upload`

### Service Layer Architecture
- **ai-service.ts**: Routes requests to multiple AI providers (Ollama, OpenAI, Claude, etc.)
- **workspace-agent.ts**: Main AI agent processing user requests, managing context, executing actions
- **project-service.ts**: Hierarchical document/category/project management
- **spreadsheet-service.ts**: Table operations, cell updates, row/column management
- **formula-engine.ts**: Spreadsheet function evaluation (50+ functions supported)

### AI Action System
WorkspaceAgent processes AI responses containing actions like:
- `create_spreadsheet`, `add_rows`, `update_cell`, `delete_row`, `add_column`
- `list_projects`, `list_project_documents`, `get_document_content`
- `get_spreadsheet_data`, `create_document`, `run_analysis`, `message`

### State Management
- **WorkspaceContext**: React context managing current project/document state
- **Config Store**: Electron-Store for persistent configuration
- **Conversation History**: Per-project conversation management

## Testing Strategy

### Test Structure
- **Unit Tests** (`src/main/services/__tests__/`): Service logic (formula engine, etc.)
- **Component Tests** (`src/renderer/components/__tests__/`): React components with React Testing Library
- **E2E Tests** (`src/test/e2e/`): Full user flows with Playwright

### Test Setup
- **Environment**: jsdom (browser-like environment for component tests)
- **Mocking**: Electron APIs mocked in `src/test/setup.ts` for isolated testing
- **Test Framework**: Vitest with jsdom preset

### Running Tests
```bash
npm test                      # Watch mode (unit + component)
npm run test:run              # Single run
npm run test:e2e              # E2E tests (requires `npm run build` first)
npm run test:coverage         # Coverage report
```

## Build Configuration Details

### Vite Config (`vite.config.ts`)
- Root directory: `src/renderer`
- Output: `dist/renderer`
- Dev server: http://localhost:5173
- Path aliases: `@/` → `src/renderer`, `@shared/` → `src/shared`
- Environment: Electron sandbox-friendly

### TypeScript Configs
- **Main** (`tsconfig.main.json`): ES2022, CommonJS for Node.js/Electron
- **Renderer** (`tsconfig.json`): ES2022, ESNext modules, JSX support, strict mode
- Path mappings enable `@/components` and `@shared/types` imports

### Electron Builder
- App ID: `com.taskstack.app`
- Targets: macOS (DMG, ZIP), Windows (NSIS, Portable), Linux (AppImage, DEB)
- Context isolation: enabled for security
- Python runtime included in distribution if present

## Common Development Tasks

### Adding a New IPC Handler
1. Add handler in `src/main/index.ts` using `ipcMain.handle()`
2. Define types in `src/shared/types.ts` if needed
3. Call from renderer using `window.api.<handler>()` (via preload)

### Adding a New Service
1. Create file in `src/main/services/service-name.ts`
2. Export class/functions with business logic
3. Call from main process IPC handlers or other services
4. Add unit tests in `src/main/services/__tests__/`

### Adding a New React Component
1. Create component in `src/renderer/components/ComponentName.tsx`
2. Use Tailwind CSS for styling (configured in `tailwind.config.js`)
3. Add component tests in `src/renderer/components/__tests__/ComponentName.test.tsx`
4. Integrate into App.tsx routing if it's a top-level view

### Working with AI Integration
- **AIService** (src/main/services/ai-service.ts) handles provider routing
- **WorkspaceAgent** (src/main/services/workspace-agent.ts) manages conversational AI
- Configuration stored in config-store with per-provider settings
- Credentials managed via credential-manager (encrypted storage)

### Configuration and Storage
- Config location:
  - macOS: `~/Library/Application Support/taskstack/config.json`
  - Windows: `%APPDATA%/taskstack/config.json`
  - Linux: `~/.config/taskstack/config.json`
- Stores: AI provider settings, UI preferences, credentials, integration settings

### Python Integration (Optional)
- Python bridge in `src/main/services/python-bridge.ts`
- Communicates with Python via subprocess
- Enable in settings to add advanced data analysis capabilities
- Requirements: `python/requirements.txt` (pandas, numpy, etc.)

## Code Quality Standards

- **Strict TypeScript**: `noUnusedLocals`, `noUnusedParameters`, `strict: true`
- **Linting**: ESLint with TypeScript support
- **Testing**: Unit tests for services, component tests for React, E2E tests for workflows
- **Security**: Context isolation enabled, preload script for safe API exposure, credential encryption

## Technologies and Versions

| Category | Technology | Version |
|----------|-----------|---------|
| Desktop | Electron | 28.0.0 |
| UI | React | 18.2.0 |
| Language | TypeScript | 5.3.0 |
| Build | Vite | 5.0.0 |
| Styling | Tailwind CSS | 3.3.6 |
| Testing | Vitest, Playwright, React Testing Library | Latest |
| AI SDKs | Anthropic, OpenAI, Ollama | Latest |

## Important Notes for Future Work

1. **IPC Security**: Always validate IPC messages; use preload script for API exposure
2. **AI Provider Routing**: Use AIService abstraction for provider-agnostic AI calls
3. **Type Safety**: Shared types in `src/shared/types.ts` prevent main/renderer deserialization issues
4. **Formula Engine**: Extensive formula support (SUM, AVERAGE, IF, CONCATENATE, etc.); extend in formula-engine.ts
5. **Document Parsing**: Multiple format support (PDF, DOCX, XLSX); parsers in document-parser.ts
6. **Action System**: AI returns JSON actions; WorkspaceAgent interprets and executes them
7. **Context Management**: WorkspaceContext tracks current project/document for UI state
8. **Configuration**: Config-store persists user settings; credential-manager handles sensitive data
