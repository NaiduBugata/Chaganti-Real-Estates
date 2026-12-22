import { createContext, useContext, useState } from 'react'

/**
 * The layout's top header owns the page title, Back button and page actions. Pages declare them with
 * <PageHeader />, which renders into the header's slots (DOM nodes kept here), so each title appears once.
 */
const Ctx = createContext(null)

export function PageHeaderProvider({ children }) {
  const [slots, setSlots] = useState({ title: null, actions: null })
  const [backTo, setBackTo] = useState(null)
  const [hideBack, setHideBack] = useState(false)
  return <Ctx.Provider value={{ slots, setSlots, backTo, setBackTo, hideBack, setHideBack }}>{children}</Ctx.Provider>
}

export const usePageHeaderSlots = () => useContext(Ctx)

