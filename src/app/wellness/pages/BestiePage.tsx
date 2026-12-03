/**
 * Bestie tab: today's planner. The check-in decides where she goes: a Member with a plan today lands on
 * it, everyone else starts the check-in, with the tab bar still showing. Old meetup links
 * (/bestie#stepsisters, /bestie?event=<id>) go to the Stepsisters section on Home.
 */
import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import InputScreen from '../bestie/InputScreen';
import { meetupForward } from '../bestie/meetupLinks';

export default function BestiePage() {
  const { search, hash } = useLocation();
  const to = meetupForward(search, hash);
  if (to) return <Navigate to={to} replace />;
  return <InputScreen withTabs />;
}
