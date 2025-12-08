declare module 'imap-simple' {
  export interface ImapSimpleOptions {
    imap: {
      user: string
      password: string
      host: string
      port: number
      tls: boolean
      authTimeout?: number
    }
  }

  export interface Message {
    attributes: any
    parts: Array<{
      which: string
      size: number
      body?: string
    }>
  }

  export interface Connection {
    openBox(boxName: string): Promise<any>
    search(criteria: any[], fetchOptions: any): Promise<Message[]>
    end(): Promise<void>
  }

  export default {
    connect(options: ImapSimpleOptions): Promise<Connection>
  }
}
