'use client'
import { useState } from 'react'
import heroesData from '@/data/heroes.json'

const byId = new Map((heroesData as any[]).map(h => [h.heroId, h.imageUrl]))
const byName = new Map((heroesData as any[]).map(h => [String(h.name).toLowerCase(), h.imageUrl]))

export function heroImage(heroId?: number, name?: string, imageUrl?: string) {
  return imageUrl || (heroId ? byId.get(heroId) : undefined) || (name ? byName.get(name.toLowerCase()) : undefined) || ''
}

export default function HeroAvatar({ heroId, name, imageUrl, className = 'w-9 h-9', textClass = 'text-sm' }: {
  heroId?: number; name: string; imageUrl?: string; className?: string; textClass?: string
}) {
  const [failed, setFailed] = useState(false)
  const src = heroImage(heroId, name, imageUrl)
  if (!src || failed) {
    return <div className={`${className} rounded-full flex items-center justify-center font-bold text-white bg-gaming-border shrink-0 ${textClass}`}>{name.charAt(0)}</div>
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={name} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className={`${className} rounded-full object-cover shrink-0 border border-gaming-border`} />
}
