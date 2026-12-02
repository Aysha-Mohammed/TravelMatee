import { useState } from 'react'
import './App.css'

import Home from './pages/Home'
import Explore from './pages/Explore'
import DestinationDetails from './pages/DestinationDetails'
import PlaceOverview from './pages/PlaceOverview'
import AiAssistant from './pages/AiAssistant'
import Login from './pages/Login'

function App() {
  const [page, setPage] = useState('home')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedDestination, setSelectedDestination] = useState(null)
  const [user, setUser] = useState(null)
  const [aiDestination, setAiDestination] = useState('')

  function handleNavigate(nextPage) {
    if (nextPage === 'about' || nextPage === 'destinations') {
      setPage('home')

      setTimeout(() => {
        document
          .getElementById(nextPage)
          ?.scrollIntoView({ behavior: 'smooth' })
      }, 100)

      return
    }

    setPage(nextPage)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // Any search (city, country, "City, Country") opens the place page
  function handleSearch(query) {
    setSearchQuery(query)
    setPage('place')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  // Opens the AI Trip Planner, optionally with a destination already filled in
  function handlePlanTrip(destination) {
    setAiDestination(destination || '')
    setPage('ai')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleDestinationSelect(destination) {
    setSelectedDestination(destination)
    setPage('details')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleLoginSuccess(userData) {
    setUser(userData)
    setPage('home')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleLogout() {
    setUser(null)
    setPage('home')
  }

  if (page === 'login') {
    return (
      <Login
        onNavigate={handleNavigate}
        onLoginSuccess={handleLoginSuccess}
      />
    )
  }

  if (page === 'place') {
    return (
      <PlaceOverview
        query={searchQuery}
        onNavigate={handleNavigate}
        onSearch={handleSearch}
        onPlanTrip={handlePlanTrip}
        user={user}
        onLogout={handleLogout}
      />
    )
  }

   if (page === 'ai') {
    return (
      <AiAssistant
        key={aiDestination}
        initialDestination={aiDestination}
        onNavigate={handleNavigate}
        onSearch={handleSearch}
        user={user}
        onLogout={handleLogout}
      />
    )
  }

  if (page === 'explore') {
    return (
      <Explore
        onNavigate={handleNavigate}
        onSearch={handleSearch}
        onDestinationSelect={handleDestinationSelect}
        initialQuery={searchQuery}
        user={user}
        onLogout={handleLogout}
      />
    )
  }

  if (page === 'details') {
    return (
      <DestinationDetails
        destination={selectedDestination}
        onNavigate={handleNavigate}
        user={user}
        onLogout={handleLogout}
      />
    )
  }

  return (
    <Home
      onNavigate={handleNavigate}
      onSearch={handleSearch}
      onDestinationSelect={handleDestinationSelect}
      user={user}
      onLogout={handleLogout}
    />
  )
}

export default App
