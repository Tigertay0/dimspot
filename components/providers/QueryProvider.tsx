'use client'

/**
 * React Query Provider
 *
 * Wraps the application with React Query's QueryClientProvider
 * This enables data fetching, caching, and synchronization throughout the app
 */

import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { shouldRetryQuery } from '@/lib/request'

interface QueryProviderProps {
  children: ReactNode
}

export function QueryProvider({ children }: QueryProviderProps) {
  // Create a client instance
  // Using useState ensures the client is only created once per session
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Data remains fresh for 30 seconds
            staleTime: 30 * 1000,
            // Cache data for 5 minutes
            gcTime: 5 * 60 * 1000,
            // One retry for a dropped connection or a server fault, none for
            // an answer the server meant (a 404, a rate limit)
            retry: shouldRetryQuery,
            // Ask even when the browser says it is offline. The default waits
            // in silence for a connection, which on screen is a list that
            // loads forever; a failure can be explained
            networkMode: 'always',
            // Refetch on window focus (useful for real-time updates)
            refetchOnWindowFocus: true,
            // Refetch on reconnect
            refetchOnReconnect: true,
          },
          mutations: {
            // Never repeat a write by itself: the first one may have landed,
            // and a second comment or report is worse than an error message
            retry: false,
            // Fail now rather than hold the write back and send it whenever
            // the connection returns, by which time it may no longer be true
            networkMode: 'always',
          },
        },
      })
  )

  useEffect(() => {
    // The library assumes it starts online. Opened without a connection, it
    // would take the first 'online' event for no change and not refetch.
    if (!navigator.onLine) onlineManager.setOnline(false)
  }, [])

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}
