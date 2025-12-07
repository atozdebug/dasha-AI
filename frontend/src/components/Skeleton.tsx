/**
 * Skeleton Loader Components
 * Provides skeleton loading states for better UX
 */

export function SkeletonBox({ className = '' }: { className?: string }) {
  return (
    <div className={`animate-pulse bg-gray-200 rounded ${className}`}></div>
  );
}

export function CampaignDetailsSkeleton() {
  return (
    <div className="space-y-8">
      {/* Header Skeleton */}
      <div className="space-y-4">
        <SkeletonBox className="h-8 w-64" />
        <div className="flex space-x-6">
          <SkeletonBox className="h-4 w-48" />
          <SkeletonBox className="h-4 w-32" />
        </div>
      </div>

      {/* Statistics Skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-gray-50 rounded-lg p-8 border border-gray-200">
            <SkeletonBox className="h-4 w-24 mb-2" />
            <SkeletonBox className="h-10 w-16" />
          </div>
        ))}
      </div>

      {/* Tabs Skeleton */}
      <div className="border-b border-gray-200">
        <div className="flex space-x-10">
          {[1, 2, 3].map((i) => (
            <SkeletonBox key={i} className="h-12 w-24" />
          ))}
        </div>
      </div>

      {/* Content Skeleton */}
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="border border-gray-200 rounded-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <SkeletonBox className="h-5 w-32" />
              <SkeletonBox className="h-8 w-24" />
            </div>
            <SkeletonBox className="h-2 w-full mb-2" />
            <SkeletonBox className="h-2 w-3/4" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function CampaignsListSkeleton() {
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200">
      <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-gray-50">
          <tr>
            {[1, 2, 3, 4, 5, 6, 7].map((i) => (
              <th key={i} className="px-6 py-4">
                <SkeletonBox className="h-4 w-20" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-200">
          {[1, 2, 3, 4, 5].map((i) => (
            <tr key={i}>
              {[1, 2, 3, 4, 5, 6, 7].map((j) => (
                <td key={j} className="px-6 py-4">
                  <SkeletonBox className="h-4 w-24" />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function BatchContactsSkeleton() {
  return (
    <div className="space-y-2">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="bg-white border border-gray-200 rounded-lg p-4">
          <div className="flex items-center space-x-3">
            <SkeletonBox className="h-4 w-4" />
            <SkeletonBox className="h-4 w-32" />
            <SkeletonBox className="h-4 w-24" />
            <SkeletonBox className="h-4 w-20" />
          </div>
        </div>
      ))}
    </div>
  );
}

