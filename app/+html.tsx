import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html'
import type { ReactNode } from 'react'

/**
 * Coquille HTML web (SDK 58) : headNodes = styles RN, bodyNodes = polices + bundle JS.
 * Sans ces nœuds, la page reste du HTML statique sans hydratation.
 */
export default function Root({ children }: { children: ReactNode }) {
  const { headNodes, bodyNodes, htmlAttributes, bodyAttributes } = useServerDocumentContext()
  return (
    <html lang="fr" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover" />
        <ScrollViewStyleReset />
        <style
          dangerouslySetInnerHTML={{
            __html: `
html, body, #root { height: 100%; margin: 0; background: #0A0716; }
body { overflow: hidden; }
`,
          }}
        />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  )
}
