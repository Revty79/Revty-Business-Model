import { useState } from 'react'
import { NavLink, useParams, Link } from 'react-router-dom'
import { Card, Feedback, useSchedule } from './base'
import { Browse, Calendar, Personal } from './Calendar'
import { Management } from './Management'
import { Editor } from './Editor'
import { Requests, Exchanges } from './Requests'
import './schedule.css'

export function Schedule() {
  const { tab = '', id } = useParams()
  const { admin, zone, shifts, templates } = useSchedule()
  const s = shifts.find((s) => s.id === id)
  const template = templates.find((t) => t.id === id)
  const [message, set] = useState('')
  const sections = [
    ['', 'My Schedule'],
    ['available', 'Available Shifts'],
    ['team', 'Team Schedule'],
    ['requests', 'Shift Requests'],
    ['exchanges', 'Shift Exchanges'],
    ...(admin ? [['manage', 'Schedule Management']] : []),
  ]
  return (
    <Feedback.Provider value={set}>
      <div className="page time-ui schedule">
        <div className="clock-row spread">
          <h1>Schedule</h1>
          <small>{zone} · Voluntary participation</small>
        </div>
        <nav className="time-tabs" aria-label="Scheduling">
          {sections.map(([path, name]) => (
            <NavLink
              end={!path}
              key={name}
              onClick={() => set('')}
              to={'/schedule' + (path ? '/' + path : '')}
            >
              {name}
            </NavLink>
          ))}
        </nav>
        {message && (
          <div className="time-tip clock-alert" role="status">
            <div className="clock-row spread">
              {message}
              <button className="text-btn" onClick={() => set('')}>
                Dismiss
              </button>
            </div>
          </div>
        )}
        <div className="time-stack" key={tab + id}>
          {tab === '' ? (
            <Personal />
          ) : tab === 'available' ? (
            <Browse />
          ) : tab === 'team' ? (
            <>
              <h2>Team Schedule</h2>
              <Calendar team />
            </>
          ) : tab === 'requests' ? (
            <Requests />
          ) : tab === 'exchanges' ? (
            <Exchanges />
          ) : tab === 'propose' ? (
            <Editor propose />
          ) : tab === 'shift' && s ? (
            <>
              <Card s={s} open />
              <Link className="text-btn" to="/">
                Home & clock
              </Link>
            </>
          ) : admin && tab === 'manage' ? (
            <Management />
          ) : admin && ['create', 'recurring'].includes(tab) ? (
            <Editor recurring={tab === 'recurring'} />
          ) : admin && tab === 'edit' && s ? (
            <Editor s={s} />
          ) : admin && tab === 'copy' && s ? (
            <Editor base={s} />
          ) : admin && tab === 'template' && template ? (
            <Editor base={template.data} />
          ) : (
            <p>Schedule item unavailable.</p>
          )}
        </div>
      </div>
    </Feedback.Provider>
  )
}
