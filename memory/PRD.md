# Cargo Tracker (CargoLine) - PRD

## Overview
A React Native + Expo mobile app for a freight forwarding company shipping packages from China to Cameroon.
Users (importers in Cameroon) can register, place package orders, track packages from supplier reception to door delivery, and view consolidated shipments (groupages).

## Tech Stack
- **Frontend**: React Native + Expo SDK 54, expo-router file-based routing, Zustand state, Axios + JWT, react-i18next, expo-haptics, expo-print, expo-secure-store/AsyncStorage, lucide-react-native icons, react-native-toast-message
- **Backend**: FastAPI + Motor (async MongoDB)
- **Storage**: MongoDB (cargo_app DB)

## Languages
French (default), English, Chinese Simplified — switchable from login & profile screens, persisted.

## Key Features
- 3-slide onboarding (first launch)
- JWT authentication: login, register (with city dropdown), forgot password (OTP), reset password
- Home: greeting, 4 KPI cards, "Ship a package" CTA, next sea/air banners, last 3 packages
- Packages list: search, filter chips, pull-to-refresh, skeleton loaders, status badges, monospace tracking numbers
- Package detail: photo carousel + zoom, info grid, vertical timeline, container card, PDF generation (quote/invoice via expo-print)
- New package: 3-step wizard (supplier / transport / confirmation) with success screen showing China warehouse address
- Shipments list: container info with progress stepper
- Profile: avatar, info, language selector, notification preferences, logout
- Notifications: chronological with read/unread, tap to navigate, mark all read

## Demo Account
- Email: `jean@cargo.cm` / Password: `demo123`
- Pre-seeded: 5 packages (varied statuses), 2 groupages, 10 notifications

## Mocked / Stubbed Areas
- **Push notifications**: in-app only (no FCM/APNS server)
- **PDF**: client-side via expo-print, shared with system share sheet
- **Photos**: not actively uploaded; falls back to placeholder image
- **Forgot password OTP**: dev_code returned in API response (toast displays it)
