import { Component, type ErrorInfo, type ReactNode } from 'react'

type Props = { children: ReactNode }
type State = { message: string | null }

/**
 * Shows the failure instead of a blank page. A render error in one module must
 * not look like "no data"; readers need to see that something broke.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { message: null }

  static getDerivedStateFromError(error: unknown): State {
    return { message: error instanceof Error ? `${error.name}: ${error.message}` : String(error) }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('Module render failed', error, info.componentStack)
  }

  render() {
    if (this.state.message) {
      return (
        <div className="moduleError">
          <h2>页面渲染失败</h2>
          <p>该模块在渲染时出错，数据文件本身可能已成功载入。</p>
          <code>{this.state.message}</code>
          <button type="button" onClick={() => this.setState({ message: null })}>重试渲染</button>
        </div>
      )
    }
    return this.props.children
  }
}
