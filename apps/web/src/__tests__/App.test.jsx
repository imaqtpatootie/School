import React from 'react';
import { render, screen, waitFor } from '../test-utils';
import App from '../App';
import * as api from '../api/client';

// Mock the API responses
describe('App', () => {
  // Mock the API client
  beforeEach(() => {
    // Reset all mocks before each test
    jest.clearAllMocks();
    
    // Default mock for the 'me' endpoint
    api.get.mockImplementation((url) => {
      if (url === '/api/auth/me') {
        return Promise.resolve({
          user: {
            id: 'user-1',
            email: 'test@example.com',
            firstName: 'Test',
            lastName: 'User',
            role: 'teacher'
          }
        });
      }
      return Promise.reject(new Error('Not found'));
    });
  });

  it('renders login page by default', async () => {
    // Override the me endpoint to return unauthorized
    api.get.mockImplementation((url) => {
      if (url === '/api/auth/me') {
        return Promise.reject({ status: 401 });
      }
      return Promise.reject(new Error('Not found'));
    });

    render(<App />);
    
    // Check if login form is rendered
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /login/i })).toBeInTheDocument();
  });

  it('redirects to dashboard when authenticated', async () => {
    // Mock the dashboard data
    api.get.mockImplementation((url) => {
      if (url === '/api/classes') {
        return Promise.resolve({ classes: [] });
      }
      if (url === '/api/notifications') {
        return Promise.resolve({ notifications: [] });
      }
      if (url === '/api/auth/me') {
        return Promise.resolve({
          user: {
            id: 'user-1',
            email: 'test@example.com',
            firstName: 'Test',
            lastName: 'User',
            role: 'teacher'
          }
        });
      }
      return Promise.reject(new Error('Not found'));
    });

    render(<App />);
    
    // Check if dashboard is rendered
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /dashboard/i })).toBeInTheDocument();
    });
  });

  it('handles server errors', async () => {
    // Mock a server error
    api.get.mockImplementation(() => Promise.reject(new Error('Server error')));
    
    // Mock console.error to avoid error logs in test output
    const originalError = console.error;
    console.error = jest.fn();
    
    render(<App />);
    
    // Should show loading state and then redirect to login
    expect(screen.getByText(/loading/i)).toBeInTheDocument();
    
    await waitFor(() => {
      expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    });
    
    // Restore console.error
    console.error = originalError;
  });

  it('sets up and cleans up EventSource for notifications', async () => {
    // Mock the EventSource
    const mockAddEventListener = jest.fn();
    const mockRemoveEventListener = jest.fn();
    const mockClose = jest.fn();
    
    global.EventSource = jest.fn(() => ({
      addEventListener: mockAddEventListener,
      removeEventListener: mockRemoveEventListener,
      close: mockClose,
    }));

    // Render the app
    const { unmount } = render(<App />);
    
    // Check if EventSource was created
    expect(global.EventSource).toHaveBeenCalledWith('/api/notifications/stream');
    
    // Check if event listener was added
    expect(mockAddEventListener).toHaveBeenCalledWith('notifications_updated', expect.any(Function));
    
    // Unmount the component
    unmount();
    
    // Check if event listener was removed and connection closed
    expect(mockRemoveEventListener).toHaveBeenCalledWith('notifications_updated', expect.any(Function));
    expect(mockClose).toHaveBeenCalled();
    
    // Clean up
    delete global.EventSource;
  });
});
