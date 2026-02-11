/**
 * Chrome Extension Messaging (Manifest V3)
 * Handles communication between popup, content script, and background
 */

/**
 * Send message to active tab's content script
 * Handles case where content script is not injected
 */
export async function sendToActiveTab(message) {
  try {
    // Get active tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    if (!tab?.id) {
      throw new Error("No active tab found");
    }
    
    try {
      // Try sending message
      const response = await chrome.tabs.sendMessage(tab.id, message);
      return { success: true, data: response };
    } catch (error) {
      // Content script not injected - inject it now
      if (error.message.includes("Receiving end does not exist")) {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ["content.js"],
        });
        
        // Retry after injection
        const response = await chrome.tabs.sendMessage(tab.id, message);
        return { success: true, data: response };
      }
      
      throw error;
    }
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Send message to specific tab
 */
export async function sendToTab(tabId, message) {
  try {
    const response = await chrome.tabs.sendMessage(tabId, message);
    return { success: true, data: response };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Send message to background service worker
 */
export async function sendToBackground(message) {
  try {
    const response = await chrome.runtime.sendMessage(message);
    return { success: true, data: response };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Listen for messages in content script or background
 */
export function onMessage(handler) {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    // Async handler support
    const result = handler(message, sender);
    
    if (result instanceof Promise) {
      result
        .then(response => sendResponse({ success: true, data: response }))
        .catch(error => sendResponse({ success: false, error: error.message }));
      return true; // Keep channel open for async response
    }
    
    // Sync response
    sendResponse({ success: true, data: result });
    return false;
  });
}

/**
 * Common message types
 */
export const MessageTypes = {
  // Popup -> Content
  SCAN_FIELDS: "SCAN_FIELDS",
  FILL_FORM: "FILL_FORM",
  GET_PAGE_INFO: "GET_PAGE_INFO",
  
  // Content -> Background
  SAVE_DATA: "SAVE_DATA",
  GET_DATA: "GET_DATA",
  
  // Background -> Content
  START_AUTOFILL: "START_AUTOFILL",
  
  // Any -> Any
  PING: "PING",
};

/**
 * Example usage in popup.js:
 * 
 * import { sendToActiveTab, MessageTypes } from './lib/messaging.js';
 * 
 * document.getElementById('autofill-btn').addEventListener('click', async () => {
 *   const result = await sendToActiveTab({
 *     type: MessageTypes.SCAN_FIELDS,
 *     payload: { includeHidden: false }
 *   });
 *   
 *   if (result.success) {
 *     console.log('Fields:', result.data.fields);
 *   } else {
 *     console.error('Error:', result.error);
 *   }
 * });
 */

/**
 * Example usage in content.js:
 * 
 * import { onMessage, MessageTypes } from './lib/messaging.js';
 * 
 * onMessage(async (message, sender) => {
 *   if (message.type === MessageTypes.SCAN_FIELDS) {
 *     const fields = scanFields();
 *     return { fields };
 *   }
 *   
 *   if (message.type === MessageTypes.FILL_FORM) {
 *     const result = await fillForm(message.payload);
 *     return result;
 *   }
 * });
 */

export default {
  sendToActiveTab,
  sendToTab,
  sendToBackground,
  onMessage,
  MessageTypes,
};
