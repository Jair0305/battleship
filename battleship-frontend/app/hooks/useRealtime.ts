'use client'

import { useEffect, useEffectEvent, useState } from 'react'
import SockJS from 'sockjs-client'
import { Client, type IMessage } from '@stomp/stompjs'
import { realtimeUrl } from '../lib/api'

type SubscriptionSpec = {
  topic: string | null | undefined
  onMessage: (message: IMessage) => void
}

export function useRealtime(subscriptions: SubscriptionSpec[], onResync?: () => void) {
  const [connectedKey, setConnectedKey] = useState('')
  const topics = subscriptions.map(sub => sub.topic).filter(Boolean).join('|')
  const deliver = useEffectEvent((topic: string, message: IMessage) => {
    subscriptions.find(sub => sub.topic === topic)?.onMessage(message)
  })
  const refresh = useEffectEvent(() => onResync?.())

  useEffect(() => {
    if (!topics) return
    let disposed = false
    const disconnected = () => { if (!disposed) setConnectedKey('') }
    const resync = () => {
      if (!disposed && document.visibilityState === 'visible') refresh()
    }
    const client = new Client({
      // STOMP calls the factory again after every disconnect. SockJS sockets
      // cannot be opened a second time.
      webSocketFactory: () => new SockJS(realtimeUrl()) as WebSocket,
      reconnectDelay: 3000,
      onConnect: () => {
        if (disposed) return
        for (const topic of topics.split('|')) {
          client.subscribe(topic, message => { if (!disposed) deliver(topic, message) })
        }
        setConnectedKey(topics)
        resync()
      },
      onDisconnect: disconnected,
      onStompError: disconnected,
      onWebSocketClose: disconnected,
    })
    document.addEventListener('visibilitychange', resync)
    window.addEventListener('online', resync)
    client.activate()
    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', resync)
      window.removeEventListener('online', resync)
      void client.deactivate()
    }
  }, [topics])

  return Boolean(topics) && connectedKey === topics
}
