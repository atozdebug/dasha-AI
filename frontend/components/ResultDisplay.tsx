/**
 * Result Display Component
 * Shows campaign start results
 */

interface ResultDisplayProps {
  result: {
    success: boolean;
    campaignId?: string;
    totalCalls?: number;
    initiated?: number;
    failed?: number;
    message?: string;
    errors?: string[];
    error?: string;
  };
}

export default function ResultDisplay({ result }: ResultDisplayProps) {
  if (!result) return null;

  return (
    <div className={`mt-6 p-4 rounded-md ${
      result.success ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'
    }`}>
      <div className="flex">
        <div className="flex-shrink-0">
          {result.success ? (
            <svg className="h-5 w-5 text-green-400" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
          ) : (
            <svg className="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
            </svg>
          )}
        </div>
        <div className="ml-3 flex-1">
          <h3 className={`text-sm font-medium ${
            result.success ? 'text-green-800' : 'text-red-800'
          }`}>
            {result.success ? 'Campaign Started Successfully' : 'Campaign Start Failed'}
          </h3>
          <div className={`mt-2 text-sm ${
            result.success ? 'text-green-700' : 'text-red-700'
          }`}>
            {result.message && <p>{result.message}</p>}
            
            {result.campaignId && (
              <p className="mt-1">
                <span className="font-medium">Campaign ID:</span> {result.campaignId}
              </p>
            )}

            {result.totalCalls !== undefined && (
              <div className="mt-2 space-y-1">
                <p>
                  <span className="font-medium">Total Calls:</span> {result.totalCalls}
                </p>
                {result.initiated !== undefined && (
                  <p>
                    <span className="font-medium">Initiated:</span> {result.initiated}
                  </p>
                )}
                {result.failed !== undefined && (
                  <p>
                    <span className="font-medium">Failed:</span> {result.failed}
                  </p>
                )}
              </div>
            )}

            {result.errors && result.errors.length > 0 && (
              <div className="mt-3">
                <p className="font-medium text-sm mb-2">Errors ({result.errors.length}):</p>
                <div className="max-h-48 overflow-y-auto bg-red-50 border border-red-200 rounded p-2">
                  <ul className="list-disc list-inside space-y-1">
                    {result.errors.map((error, idx) => (
                      <li key={idx} className="text-xs text-red-700 break-words">{error}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {result.error && (
              <p className="mt-2">{result.error}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

