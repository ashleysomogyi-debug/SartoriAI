// Resend email integration for sending transactional emails
import { Resend } from 'resend';

let connectionSettings: any;

async function getCredentials() {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY 
    ? 'repl ' + process.env.REPL_IDENTITY 
    : process.env.WEB_REPL_RENEWAL 
    ? 'depl ' + process.env.WEB_REPL_RENEWAL 
    : null;

  if (!xReplitToken) {
    throw new Error('X_REPLIT_TOKEN not found for repl/depl');
  }

  const response = await fetch(
    'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=resend',
    {
      headers: {
        'Accept': 'application/json',
        'X_REPLIT_TOKEN': xReplitToken
      }
    }
  );
  
  const data = await response.json();
  console.log('[Email] Connector response:', JSON.stringify(data, null, 2));
  
  connectionSettings = data.items?.[0];

  if (!connectionSettings || (!connectionSettings.settings?.api_key)) {
    console.error('[Email] No valid Resend connection found. Settings:', connectionSettings?.settings);
    throw new Error('Resend not connected');
  }
  
  const apiKey = connectionSettings.settings.api_key;
  console.log('[Email] API key retrieved, length:', apiKey?.length, 'starts with:', apiKey?.substring(0, 10));
  
  return {
    apiKey: apiKey, 
    fromEmail: connectionSettings.settings.from_email
  };
}

// WARNING: Never cache this client.
// Access tokens expire, so a new client must be created each time.
export async function getUncachableResendClient() {
  const credentials = await getCredentials();
  return {
    client: new Resend(credentials.apiKey),
    fromEmail: credentials.fromEmail || 'onboarding@resend.dev'
  };
}

export interface WelcomeEmailData {
  toEmail: string;
  learnerName: string;
  organizationName: string;
  loginUrl: string;
  tempPassword?: string;
}

export async function sendWelcomeEmail(data: WelcomeEmailData): Promise<{ success: boolean; error?: string }> {
  try {
    console.log(`[Email] Sending welcome email to ${data.toEmail} for org ${data.organizationName}`);
    
    let client: Resend;
    let fromEmail: string;
    
    try {
      const resendClient = await getUncachableResendClient();
      client = resendClient.client;
      fromEmail = resendClient.fromEmail;
      console.log(`[Email] Using from address: ${fromEmail}`);
    } catch (credError: any) {
      console.error(`[Email] Failed to get Resend credentials:`, credError.message);
      return { success: false, error: `Resend configuration error: ${credError.message}` };
    }
    
    const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Welcome to SartoriAI</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; border-radius: 10px 10px 0 0; text-align: center;">
    <h1 style="color: white; margin: 0; font-size: 28px;">Welcome to SartoriAI</h1>
    <p style="color: rgba(255,255,255,0.9); margin: 10px 0 0 0;">AI-Powered Sales Training Platform</p>
  </div>
  
  <div style="background: #f9fafb; padding: 30px; border: 1px solid #e5e7eb; border-top: none;">
    <h2 style="color: #1f2937; margin-top: 0;">Hello ${data.learnerName},</h2>
    
    <p>You've been invited to join <strong>${data.organizationName}</strong> on SartoriAI, our AI-powered sales training platform.</p>
    
    <p>SartoriAI helps you master sales qualification skills through realistic roleplay scenarios with AI-powered decision-makers. You'll receive real-time feedback on your progress as you develop your skills.</p>
    
    <div style="background: white; border: 1px solid #e5e7eb; border-radius: 8px; padding: 20px; margin: 25px 0;">
      <h3 style="margin-top: 0; color: #374151;">Your Login Details</h3>
      <p style="margin-bottom: 5px;"><strong>Email:</strong> ${data.toEmail}</p>
      ${data.tempPassword ? `<p style="margin-bottom: 5px;"><strong>Temporary Password:</strong> ${data.tempPassword}</p>` : ''}
    </div>
    
    <div style="text-align: center; margin: 30px 0;">
      <a href="${data.loginUrl}" style="display: inline-block; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; text-decoration: none; padding: 14px 30px; border-radius: 8px; font-weight: 600; font-size: 16px;">Get Started</a>
    </div>
    
    ${data.tempPassword ? '<p style="color: #6b7280; font-size: 14px;">For security, please change your password after your first login.</p>' : ''}
    
    <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 25px 0;">
    
    <p style="color: #6b7280; font-size: 14px; margin-bottom: 0;">If you have any questions, please contact your organization administrator.</p>
  </div>
  
  <div style="background: #1f2937; padding: 20px; border-radius: 0 0 10px 10px; text-align: center;">
    <p style="color: #9ca3af; font-size: 12px; margin: 0;">This email was sent by SartoriAI on behalf of ${data.organizationName}.</p>
  </div>
</body>
</html>
    `;

    const textContent = `
Welcome to SartoriAI

Hello ${data.learnerName},

You've been invited to join ${data.organizationName} on SartoriAI, our AI-powered sales training platform.

SartoriAI helps you master sales qualification skills through realistic roleplay scenarios with AI-powered decision-makers.

Your Login Details:
- Email: ${data.toEmail}
${data.tempPassword ? `- Temporary Password: ${data.tempPassword}` : ''}

Get started: ${data.loginUrl}

${data.tempPassword ? 'For security, please change your password after your first login.' : ''}

If you have any questions, please contact your organization administrator.
    `;

    console.log(`[Email] Calling Resend API to send to ${data.toEmail}...`);
    const result = await client.emails.send({
      from: fromEmail,
      to: data.toEmail,
      subject: `Welcome to SartoriAI - You've been invited to ${data.organizationName}`,
      html: htmlContent,
      text: textContent
    });

    console.log(`[Email] Resend API response:`, JSON.stringify(result, null, 2));

    if (result.error) {
      console.error('[Email] Resend error:', result.error);
      return { success: false, error: result.error.message };
    }

    console.log(`[Email] Successfully sent welcome email to ${data.toEmail}, id: ${result.data?.id}`);
    return { success: true };
  } catch (error: any) {
    console.error('[Email] Failed to send welcome email:', error);
    return { success: false, error: error.message || 'Failed to send email' };
  }
}

export async function sendBulkWelcomeEmails(
  learners: WelcomeEmailData[]
): Promise<{ successful: number; failed: number; errors: string[] }> {
  const results = { successful: 0, failed: 0, errors: [] as string[] };
  
  for (const learner of learners) {
    const result = await sendWelcomeEmail(learner);
    if (result.success) {
      results.successful++;
    } else {
      results.failed++;
      results.errors.push(`${learner.toEmail}: ${result.error}`);
    }
  }
  
  return results;
}
