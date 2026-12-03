import { createContext, useContext } from 'react'

export const ThreadlyContext = createContext(null)

export function useThreadly() {
  return useContext(ThreadlyContext)
}
