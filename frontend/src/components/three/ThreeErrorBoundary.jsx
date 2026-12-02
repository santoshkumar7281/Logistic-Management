import React from 'react';

/**
 * React Error Boundary specifically isolating WebGL / Three.js 3D canvases.
 * If a browser lacks WebGL support or loses GPU context, falls back gracefully
 * so navigation, auth forms, and logistics content keep working seamlessly.
 */
export default class ThreeErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback || null;
    }
    return this.props.children;
  }
}
