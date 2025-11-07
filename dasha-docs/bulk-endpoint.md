# Schedule multiple voice calls with an AI agent

## OpenAPI

````yaml https://blackbox.dasha.ai/swagger/v1/swagger.json post /api/v1/calls/bulk
paths:
  path: /api/v1/calls/bulk
  method: post
  servers:
    - url: https://blackbox.dasha.ai
      description: BlackBox Agent API
  request:
    security:
      - title: ApiKey
        parameters:
          query: {}
          header: {}
          cookie: {}
      - title: OAuth
        parameters:
          query: {}
          header:
            Authorization:
              type: oauth2
          cookie: {}
    parameters:
      path: {}
      query:
        agentId:
          schema:
            - type: string
              description: Target agent ID for call execution
      header: {}
      cookie: {}
    body:
      application/json:
        schemaArray:
          - type: array
            items:
              allOf:
                - $ref: '#/components/schemas/CallEnqueueRequestDto'
        examples:
          example:
            value:
              - endpoint: <string>
                additionalData: {}
                priority: 1
                callDeadline: null
                timezone: null
        description: Array of call configurations to schedule
      text/json:
        schemaArray:
          - type: array
            items:
              allOf:
                - $ref: '#/components/schemas/CallEnqueueRequestDto'
        examples:
          example:
            value:
              - endpoint: <string>
                additionalData: {}
                priority: 1
                callDeadline: null
                timezone: null
        description: Array of call configurations to schedule
      application/*+json:
        schemaArray:
          - type: array
            items:
              allOf:
                - $ref: '#/components/schemas/CallEnqueueRequestDto'
        examples:
          example:
            value:
              - endpoint: <string>
                additionalData: {}
                priority: 1
                callDeadline: null
                timezone: null
        description: Array of call configurations to schedule
  response:
    '201':
      application/json:
        schemaArray:
          - type: array
            items:
              allOf:
                - $ref: '#/components/schemas/CallEnqueueResponseDto'
        examples:
          example:
            value:
              - endpoint: <string>
                additionalData: {}
                priority: 123
                callDeadline: '2023-11-07T05:31:56Z'
                timezone: <string>
                callId: <string>
                orgId: <string>
                agentId: <string>
                createdTime: '2023-11-07T05:31:56Z'
                status: Unknown
                nextScheduleTime: '2023-11-07T05:31:56Z'
        description: Calls scheduled successfully
    '400':
      application/json:
        schemaArray:
          - type: object
            properties:
              type:
                allOf:
                  - &ref_0
                    type: string
                    nullable: true
              title:
                allOf:
                  - &ref_1
                    type: string
                    nullable: true
              status:
                allOf:
                  - &ref_2
                    type: integer
                    format: int32
                    nullable: true
              detail:
                allOf:
                  - &ref_3
                    type: string
                    nullable: true
              instance:
                allOf:
                  - &ref_4
                    type: string
                    nullable: true
            refIdentifier: '#/components/schemas/ProblemDetails'
            additionalProperties:
              allOf:
                - &ref_5 {}
        examples:
          example:
            value:
              type: <string>
              title: <string>
              status: 123
              detail: <string>
              instance: <string>
        description: Invalid requests or validation errors
    '401':
      application/json:
        schemaArray:
          - type: object
            properties:
              type:
                allOf:
                  - *ref_0
              title:
                allOf:
                  - *ref_1
              status:
                allOf:
                  - *ref_2
              detail:
                allOf:
                  - *ref_3
              instance:
                allOf:
                  - *ref_4
            refIdentifier: '#/components/schemas/ProblemDetails'
            additionalProperties:
              allOf:
                - *ref_5
        examples:
          example:
            value:
              type: <string>
              title: <string>
              status: 123
              detail: <string>
              instance: <string>
        description: Invalid or missing API key
    '403':
      application/json:
        schemaArray:
          - type: object
            properties:
              type:
                allOf:
                  - *ref_0
              title:
                allOf:
                  - *ref_1
              status:
                allOf:
                  - *ref_2
              detail:
                allOf:
                  - *ref_3
              instance:
                allOf:
                  - *ref_4
            refIdentifier: '#/components/schemas/ProblemDetails'
            additionalProperties:
              allOf:
                - *ref_5
        examples:
          example:
            value:
              type: <string>
              title: <string>
              status: 123
              detail: <string>
              instance: <string>
        description: Insufficient permissions or agent not accessible
    '404':
      application/json:
        schemaArray:
          - type: object
            properties:
              type:
                allOf:
                  - *ref_0
              title:
                allOf:
                  - *ref_1
              status:
                allOf:
                  - *ref_2
              detail:
                allOf:
                  - *ref_3
              instance:
                allOf:
                  - *ref_4
            refIdentifier: '#/components/schemas/ProblemDetails'
            additionalProperties:
              allOf:
                - *ref_5
        examples:
          example:
            value:
              type: <string>
              title: <string>
              status: 123
              detail: <string>
              instance: <string>
        description: Specified agent does not exist in organization
    '500':
      _mintlify/placeholder:
        schemaArray:
          - type: any
            description: Database error or scheduling system failure
        examples: {}
        description: Database error or scheduling system failure
  deprecated: false
  type: path
components:
  schemas:
    CallEnqueueRequestDto:
      required:
        - endpoint
      type: object
      properties:
        endpoint:
          minLength: 1
          type: string
        additionalData:
          type: object
          additionalProperties: {}
          nullable: true
        priority:
          type: integer
          format: int32
          default: 1
          nullable: true
        callDeadline:
          type: string
          format: date-time
          default: null
          nullable: true
        timezone:
          type: string
          default: null
          nullable: true
      additionalProperties: false
    CallEnqueueResponseDto:
      required:
        - agentId
        - callId
        - createdTime
        - endpoint
        - nextScheduleTime
        - orgId
        - status
      type: object
      properties:
        endpoint:
          minLength: 1
          type: string
        additionalData:
          type: object
          additionalProperties: {}
          nullable: true
        priority:
          type: integer
          format: int32
          nullable: true
        callDeadline:
          type: string
          format: date-time
          nullable: true
        timezone:
          type: string
          nullable: true
        callId:
          minLength: 1
          type: string
        orgId:
          minLength: 1
          type: string
        agentId:
          minLength: 1
          type: string
        createdTime:
          type: string
          format: date-time
        status:
          allOf:
            - $ref: '#/components/schemas/CallStatus'
        nextScheduleTime:
          type: string
          format: date-time
      additionalProperties: false
    CallStatus:
      enum:
        - Unknown
        - Created
        - Pending
        - Queued
        - Completed
        - Failed
        - Canceled
        - Running
      type: string

````