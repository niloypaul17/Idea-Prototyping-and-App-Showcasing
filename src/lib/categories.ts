import {
  BookOpen,
  Briefcase,
  Car,
  Coffee,
  HandHelping,
  HeartPulse,
  LifeBuoy,
  MapPin,
  Package,
  Repeat,
  Search,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { Category } from '../types'

// One engine, different labels: every category shares the same post -> match -> handshake flow.
export const CATEGORIES: Record<Category, { label: string; icon: LucideIcon; hint: string }> = {
  study: {
    label: 'Study & skill swap',
    icon: BookOpen,
    hint: 'Stuck on recursion, need 15 minutes',
  },
  campus: { label: 'Campus & places', icon: MapPin, hint: 'Need a charger at the library' },
  relay: { label: 'Relay & errands', icon: Package, hint: 'Bring my lab coat from Hall 2' },
  ride: { label: 'Ride & commute', icon: Car, hint: 'Going to Mirpur at 5 PM, 2 seats' },
  tour: { label: 'Tour & travel', icon: Search, hint: 'First time in Sylhet, need a local guide' },
  adda: { label: 'Adda & meetups', icon: Coffee, hint: 'Football at 6, need 4 more' },
  work: { label: 'Work & business', icon: Briefcase, hint: 'Need a logo for my small shop' },
  jobs: { label: 'Jobs & internships', icon: Users, hint: 'Our office can refer 2 interns' },
  urgent: { label: 'Urgent & blood', icon: HeartPulse, hint: 'Need O− blood at Dhaka Medical' },
  borrow: {
    label: 'Share & borrow',
    icon: Repeat,
    hint: 'Need a scientific calculator for 1 hour',
  },
  lost: { label: 'Lost & found', icon: LifeBuoy, hint: 'Found a blue ID card at the bus stop' },
  relief: { label: 'Relief & volunteer', icon: HandHelping, hint: 'Dry food for 20 families' },
}

export const CATEGORY_KEYS = Object.keys(CATEGORIES) as Category[]
