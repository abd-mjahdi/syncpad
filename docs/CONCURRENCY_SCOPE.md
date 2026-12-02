Concurrency Handling: for preserving edits when multiple users edit simultaneously.
Insert Ordering: for defining a consistent order when users insert at the same position.
Insert/Delete Transformation: for keeping positions correct when an insertion and deletion happen simultaneously.
Operation Ordering: for ensuring all clients process operations in the same authoritative order.
Reconnection Recovery: for retrieving the latest document state after reconnecting.
Duplicate Prevention: for preventing the same operation from being applied more than once.
Network Delay Handling: for processing delayed operations consistently.