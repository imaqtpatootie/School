import React from 'react';
import { render, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';

// Create a custom render function that includes providers
const AllTheProviders = ({ children }) => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        {children}
      </BrowserRouter>
    </QueryClientProvider>
  );
};

const customRender = (ui, options) =>
  render(ui, { wrapper: AllTheProviders, ...options });

// Re-export everything
export * from '@testing-library/react';
// Override render method
export { customRender as render };

// Helper function to mock API responses
export const mockApiResponse = (mockImpl) => {
  const { get, post, put, del } = require('./api/client');
  
  if (mockImpl.get) get.mockImplementation(mockImpl.get);
  if (mockImpl.post) post.mockImplementation(mockImpl.post);
  if (mockImpl.put) put.mockImplementation(mockImpl.put);
  if (mockImpl.delete) del.mockImplementation(mockImpl.delete);
};

// Helper to wait for async operations
export const waitForData = async (time = 0) => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, time));
  });
};
