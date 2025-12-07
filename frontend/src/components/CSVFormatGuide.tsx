/**
 * CSV Format Guide Component
 * Shows the expected CSV format with examples
 */

export default function CSVFormatGuide() {
  const exampleCSV = `phone,name,company,notes
+15551234567,John Doe,Acme Corp,First test call
+15559876543,Jane Smith,Tech Solutions,Second test call
15555551234,Bob Johnson,Global Inc,Third test call`;

  return (
    <div className="mt-4 p-4 bg-gray-50 border border-gray-200 rounded-md">
      <details className="group">
        <summary className="cursor-pointer text-sm font-medium text-gray-700 hover:text-gray-900">
          📖 CSV Format Guide
        </summary>
        <div className="mt-3 space-y-3">
          <div>
            <h4 className="text-xs font-semibold text-gray-700 mb-2">Required Columns:</h4>
            <ul className="text-xs text-gray-600 space-y-1 ml-4">
              <li>
                <code className="bg-gray-200 px-1.5 py-0.5 rounded">phone</code> - Phone number in E.164 format (e.g., +15551234567). The system will automatically add the + prefix if missing.
              </li>
            </ul>
          </div>
          
          <div>
            <h4 className="text-xs font-semibold text-gray-700 mb-2">Optional Columns:</h4>
            <ul className="text-xs text-gray-600 space-y-1 ml-4">
              <li><code className="bg-gray-200 px-1.5 py-0.5 rounded">name</code> - Contact name</li>
              <li>Any other columns (e.g., <code className="bg-gray-200 px-1.5 py-0.5 rounded">company</code>, <code className="bg-gray-200 px-1.5 py-0.5 rounded">notes</code>) will be passed as metadata in additionalData</li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-gray-700 mb-2">Example CSV:</h4>
            <pre className="text-xs bg-gray-800 text-gray-100 p-3 rounded overflow-x-auto">
              <code>{exampleCSV}</code>
            </pre>
          </div>

          <div className="pt-2 border-t border-gray-200">
            <a
              href="/sample-calls.csv"
              download="sample-calls.csv"
              className="inline-flex items-center text-xs font-medium text-indigo-600 hover:text-indigo-800"
            >
              <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              Download Sample CSV File
            </a>
          </div>
        </div>
      </details>
    </div>
  );
}

