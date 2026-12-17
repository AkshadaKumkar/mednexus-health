import { Bot, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { PageHeader, Alert } from '../../components/ui';
import ChatPanel from '../../components/ChatPanel';

export default function PatientAssistant() {
  const { user } = useAuth();
  return (
    <div>
      <PageHeader title="Health Assistant" subtitle="Ask questions about your own health record in plain language" icon={Bot} />
      <div className="grid gap-6 lg:grid-cols-3">
        <ChatPanel
          className="h-[620px] lg:col-span-2"
          endpoint="/assistant"
          title="MedNexus Health Assistant"
          subtitle="Answers are based on your record"
          greeting={`Hi ${user.name.split(' ')[0]}! I can explain your medicines, lab results, allergies and upcoming care. What would you like to know?`}
          suggestions={['Summarize my health', 'What medicines am I taking?', 'Are my lab results normal?', 'What should I focus on?', 'Lifestyle tips for me']}
        />
        <div className="space-y-4">
          <Alert tone="amber" icon={ShieldAlert} title="Not a substitute for a doctor">
            The assistant explains information already in your record and offers general guidance. It does not diagnose or prescribe. In an emergency call 108 / 112.
          </Alert>
          <div className="card p-5 text-sm text-slate-600">
            <p className="font-semibold text-slate-900">Try asking</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>When was my last visit?</li>
              <li>What am I allergic to?</li>
              <li>Which vaccines have I had?</li>
              <li>What is my risk level?</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
